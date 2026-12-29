import { describe, expect, it } from 'vitest';
import { ExecutionStatus, RunSummaryDto } from '../models/api.models';
import {
  bestSentence,
  bitacora,
  buildObservatory,
  cellStats,
  durationDomain,
  durationTicks,
  eligible,
  fasterExcluded,
  filterObservations,
  formatDateTime,
  formatDay,
  formatDayYear,
  formatPercent,
  formatSecondsPlain,
  formatSecondsRange,
  lastObservationAt,
  modelIndex,
  modelList,
  noBestText,
  observationKey,
  pickBest,
  placeTooltip,
  MIN_TREND_SAMPLES,
  TREND_TITLE,
  axisTicks,
  cellSeries,
  formatDelta,
  lowCompletion,
  raceOrder,
  stackLevels,
  trendDelta,
  trendDomain,
  shortRunId,
  stageList,
  timeDomain,
  toObservations,
} from './observatory';

/** Pure Observatorio helpers (S4): observations, cell stats, the "Mejor" rule and the scales. */

const DAY = 86_400_000;
const NOW = Date.parse('2026-05-14T18:41:00Z');

type StepSpec = [status: 'C' | 'F' | 'X', durationMs: number, stepId?: string];
const STATUS: Record<'C' | 'F' | 'X', ExecutionStatus> = { C: 'COMPLETED', F: 'FAILED', X: 'CANCELLED' };

function run(
  id: string,
  model: string,
  createdAt: string | number,
  steps: StepSpec[] | undefined,
  pipelineId = 'dev',
): RunSummaryDto {
  return {
    id,
    pipelineId,
    pipelineName: pipelineId.toUpperCase(),
    model,
    status: 'COMPLETED',
    totalDurationMs: 0,
    stepCount: steps?.length ?? 0,
    createdAt: typeof createdAt === 'number' ? new Date(createdAt).toISOString() : createdAt,
    steps: steps?.map(([s, durationMs, stepId], stepIndex) => ({
      stepIndex,
      stepId: stepId ?? `s${stepIndex}`,
      agentId: `agent-${stepId ?? `s${stepIndex}`}`,
      displayName: `Etapa ${stepId ?? `s${stepIndex}`}`,
      status: STATUS[s],
      durationMs,
    })),
  };
}

/** One-step runs of `model` for stage `s0` with the given (status, duration) list. */
function runsFor(model: string, specs: StepSpec[], startId = 1, at = NOW - DAY): RunSummaryDto[] {
  return specs.map((spec, i) => run(`${model}-${startId + i}`, model, at + i * 1000, [spec]));
}

const obsOf = (runs: RunSummaryDto[]) => toObservations(runs);
const cellOf = (model: string, specs: StepSpec[]) => cellStats(obsOf(runsFor(model, specs)), 's0', model);
const C = (ms: number): StepSpec => ['C', ms];

describe('toObservations', () => {
  it('returns nothing for no runs', () => {
    expect(toObservations([])).toEqual([]);
  });

  it('treats a run without steps as no observations', () => {
    expect(toObservations([run('r1', 'm', NOW, undefined)])).toEqual([]);
    expect(toObservations([run('r1', 'm', NOW, [])])).toEqual([]);
  });

  it('emits one observation per persisted step with the run context', () => {
    const [a, b] = toObservations([run('r1', 'qwen3:8b', '2026-05-14T10:00:00Z', [['C', 1500, 'gen'], ['F', 700, 'rev']])]);
    expect(a).toEqual({
      runId: 'r1',
      createdAt: Date.parse('2026-05-14T10:00:00Z'),
      pipelineId: 'dev',
      pipelineName: 'DEV',
      model: 'qwen3:8b',
      stepIndex: 0,
      stepId: 'gen',
      agentId: 'agent-gen',
      displayName: 'Etapa gen',
      status: 'COMPLETED',
      durationMs: 1500,
    });
    expect(b.stepIndex).toBe(1);
    expect(b.status).toBe('FAILED');
    expect(b.createdAt).toBe(a.createdAt);
  });

  it('skips runs whose createdAt is not a valid date', () => {
    expect(toObservations([run('r1', 'm', 'not-a-date', [C(1000)])])).toEqual([]);
  });
});

describe('filterObservations', () => {
  const at = (id: string, t: number, pipelineId = 'dev') => run(id, 'm', t, [C(1000)], pipelineId);
  const obs = toObservations([
    at('exact7', NOW - 7 * DAY),
    at('just-out7', NOW - 7 * DAY - 1),
    at('d20', NOW - 20 * DAY),
    at('exact30', NOW - 30 * DAY),
    at('d60', NOW - 60 * DAY),
    at('other', NOW - DAY, 'bug'),
  ]);
  const ids = (period: '7d' | '30d' | 'all', pipelineId = 'dev') =>
    filterObservations(obs, { pipelineId, period, now: NOW }).map((o: { runId: string }) => o.runId).sort();

  it('keeps only the selected pipeline', () => {
    expect(ids('all', 'bug')).toEqual(['other']);
  });

  it('period start is inclusive: exactly now - N days is kept, one ms older is not', () => {
    expect(ids('7d')).toEqual(['exact7']);
    expect(ids('30d')).toEqual(['d20', 'exact30', 'exact7', 'just-out7']);
  });

  it('"all" keeps the whole history of the pipeline', () => {
    expect(ids('all')).toEqual(['d20', 'd60', 'exact30', 'exact7', 'just-out7']);
  });

  it('uses the injected now, never the clock', () => {
    const later = filterObservations(obs, { pipelineId: 'dev', period: '7d', now: NOW + 100 * DAY });
    expect(later).toEqual([]);
  });

  it('returns nothing for empty input', () => {
    expect(filterObservations([], { pipelineId: 'dev', period: 'all', now: NOW })).toEqual([]);
  });
});

describe('lastObservationAt', () => {
  it('is null for no observations', () => {
    expect(lastObservationAt([])).toBeNull();
  });

  it('is the newest createdAt regardless of input order', () => {
    const obs = toObservations([run('a', 'm', 5000, [C(1)]), run('b', 'm', 9000, [C(1)]), run('c', 'm', 1000, [C(1)])]);
    expect(lastObservationAt(obs)).toBe(9000);
  });
});

describe('stageList', () => {
  it('is empty for no observations', () => {
    expect(stageList([])).toEqual([]);
  });

  it('orders stages by stepIndex with the displayName, de-duplicated by stepId', () => {
    const obs = toObservations([
      run('r1', 'm', NOW, [C(1), C(2), C(3)].map((s, i) => [s[0], s[1], ['gen', 'test', 'rev'][i]] as StepSpec)),
      run('r2', 'm', NOW, [['F', 5, 'gen'], ['C', 5, 'test']]),
    ]);
    expect(stageList(obs)).toEqual([
      { stepId: 'gen', agentId: 'agent-gen', name: 'Etapa gen', stepIndex: 0 },
      { stepId: 'test', agentId: 'agent-test', name: 'Etapa test', stepIndex: 1 },
      { stepId: 'rev', agentId: 'agent-rev', name: 'Etapa rev', stepIndex: 2 },
    ]);
  });

  it('keeps a stage that only ever failed or was cancelled', () => {
    const obs = toObservations([run('r1', 'm', NOW, [['F', 5, 'gen']])]);
    expect(stageList(obs).map((s: { stepId: string }) => s.stepId)).toEqual(['gen']);
  });
});

describe('modelList / modelIndex', () => {
  const runs = [
    ...runsFor('b-model', [C(1), C(1), C(1)], 1),
    ...runsFor('a-model', [C(1), C(1), C(1)], 1),
    ...runsFor('c-model', [C(1)], 1),
    ...runsFor('z-model', [C(1), C(1), C(1), C(1)], 1),
  ];

  it('is empty for no observations', () => {
    expect(modelList([])).toEqual([]);
  });

  it('orders by observation count desc, then by name', () => {
    expect(modelList(obsOf(runs))).toEqual(['z-model', 'a-model', 'b-model', 'c-model']);
  });

  it('gives a stable index by sorted name, independent of input order', () => {
    const models = modelList(obsOf(runs));
    const reversed = [...models].reverse();
    for (const m of models) {
      expect(modelIndex(m, models)).toBe(modelIndex(m, reversed));
    }
    expect(models.map((m: string) => modelIndex(m, models)).sort()).toEqual([0, 1, 2, 3]);
    expect(modelIndex('a-model', models)).toBe(0);
    expect(modelIndex('b-model', models)).toBe(1);
    expect(modelIndex('c-model', models)).toBe(2);
    expect(modelIndex('z-model', models)).toBe(3);
  });

  it('keeps the same index when the model list shrinks only if the sorted position is unchanged', () => {
    expect(modelIndex('llama3.2:3b', ['qwen3:8b', 'mistral:7b', 'llama3.2:3b'])).toBe(0);
    expect(modelIndex('mistral:7b', ['qwen3:8b', 'mistral:7b', 'llama3.2:3b'])).toBe(1);
    expect(modelIndex('qwen3:8b', ['qwen3:8b', 'mistral:7b', 'llama3.2:3b'])).toBe(2);
  });

  it('does not duplicate repeated names and returns -1 for an unknown model', () => {
    expect(modelIndex('b', ['b', 'a', 'b'])).toBe(1);
    expect(modelIndex('nope', ['a', 'b'])).toBe(-1);
  });
});

describe('cellStats', () => {
  it('is all zero / null for a cell without observations', () => {
    expect(cellStats([], 's0', 'm')).toEqual({
      model: 'm',
      stageId: 's0',
      observed: 0,
      completed: 0,
      failed: 0,
      cancelled: 0,
      n: 0,
      rate: 0,
      median: null,
      p25: null,
      p75: null,
      min: null,
      max: null,
      lastAt: null,
    });
  });

  it('only counts the requested stage and model', () => {
    const obs = toObservations([
      run('r1', 'm', NOW, [['C', 1000, 'gen'], ['C', 9000, 'rev']]),
      run('r2', 'other', NOW, [['C', 5000, 'gen']]),
    ]);
    const c = cellStats(obs, 'gen', 'm');
    expect(c.observed).toBe(1);
    expect(c.median).toBe(1000);
  });

  it('counts observed, completed, failed, cancelled and the rate', () => {
    const c = cellOf('m', [C(10), C(20), ['F', 5], ['X', 3], C(30)]);
    expect([c.observed, c.completed, c.failed, c.cancelled, c.n]).toEqual([5, 3, 1, 1, 3]);
    expect(c.rate).toBeCloseTo(0.6, 10);
  });

  it('computes quantiles by linear interpolation (type 7) against hand-computed values', () => {
    // sorted 10,20,30,40 (ms): pos = (n-1)p -> p25 = 0.75 -> 17.5, median = 1.5 -> 25, p75 = 2.25 -> 32.5
    const c = cellOf('m', [C(40), C(10), C(30), C(20)]);
    expect(c.median).toBe(25);
    expect(c.p25).toBe(17.5);
    expect(c.p75).toBe(32.5);
    expect(c.min).toBe(10);
    expect(c.max).toBe(40);
  });

  it('odd count: the median is the middle value; one sample collapses every quantile', () => {
    const odd = cellOf('m', [C(7), C(1), C(100), C(3), C(50)]); // sorted 1,3,7,50,100
    expect([odd.p25, odd.median, odd.p75]).toEqual([3, 7, 50]);
    const one = cellOf('m', [C(42)]);
    expect([one.p25, one.median, one.p75, one.min, one.max]).toEqual([42, 42, 42, 42, 42]);
  });

  it('failed and cancelled steps never enter the median or the extremes', () => {
    const c = cellOf('m', [C(10), C(20), C(30), ['F', 1], ['X', 999_999]]);
    expect(c.median).toBe(20);
    expect(c.min).toBe(10);
    expect(c.max).toBe(30);
    expect(c.n).toBe(3);
  });

  it('a stage that only failed has observed > 0 but n = 0 and null stats', () => {
    const c = cellOf('m', [['F', 10], ['F', 20]]);
    expect([c.observed, c.failed, c.n, c.rate]).toEqual([2, 2, 0, 0]);
    expect([c.median, c.p25, c.p75, c.min, c.max]).toEqual([null, null, null, null, null]);
  });

  it('a stage that was only cancelled has n = 0 and null stats', () => {
    const c = cellOf('m', [['X', 10]]);
    expect([c.observed, c.cancelled, c.n, c.rate, c.median]).toEqual([1, 1, 0, 0, null]);
  });

  it('lastAt is the newest observation of the cell, whatever its status', () => {
    const obs = toObservations([
      run('r1', 'm', 1000, [C(1)]),
      run('r2', 'm', 3000, [['F', 1]]),
      run('r3', 'm', 2000, [C(1)]),
    ]);
    expect(cellStats(obs, 's0', 'm').lastAt).toBe(3000);
  });
});

describe('eligible / pickBest (S4)', () => {
  it('n = 2 is not eligible, n = 3 is (rate 1)', () => {
    expect(eligible(cellOf('m', [C(1), C(2)]))).toBe(false);
    expect(eligible(cellOf('m', [C(1), C(2), C(3)]))).toBe(true);
  });

  it('rate exactly 0.8 is eligible; just below is not', () => {
    const exact = cellOf('m', [C(1), C(2), C(3), C(4), ['F', 1]]); // 4/5
    expect(exact.rate).toBe(0.8);
    expect(eligible(exact)).toBe(true);
    const below = cellOf('m', [C(1), C(2), C(3), C(4), ['F', 1], ['F', 1], ['F', 1]]); // 4/7 and 3/4 variants below
    expect(eligible(below)).toBe(false);
    const justBelow = cellOf('m', [...Array.from({ length: 19 }, () => C(1)), ...Array.from({ length: 5 }, () => ['F', 1] as StepSpec)]);
    expect(justBelow.rate).toBeCloseTo(19 / 24, 10); // 0.7917 < 0.8
    expect(eligible(justBelow)).toBe(false);
  });

  it('no observations at all -> no-data', () => {
    expect(pickBest([])).toEqual({ kind: 'none', reason: 'no-data' });
    expect(pickBest([cellStats([], 's0', 'm')])).toEqual({ kind: 'none', reason: 'no-data' });
  });

  it('no model with n >= 3 -> insufficient (even if one is very fast)', () => {
    const cells = [cellOf('a', [C(1), C(1)]), cellOf('b', [C(5), ['F', 1]])];
    expect(pickBest(cells)).toEqual({ kind: 'none', reason: 'insufficient' });
  });

  it('only-failed / only-cancelled stages are insufficient, not low-completion', () => {
    expect(pickBest([cellOf('a', [['F', 1], ['F', 1], ['F', 1]])])).toEqual({ kind: 'none', reason: 'insufficient' });
    expect(pickBest([cellOf('a', [['X', 1], ['X', 1], ['X', 1]])])).toEqual({ kind: 'none', reason: 'insufficient' });
  });

  it('some model has n >= 3 but none reaches 80 % -> low-completion', () => {
    const slow = cellOf('a', [C(1), C(1), C(1), ['F', 1], ['F', 1]]); // 3/5 = 0.6
    expect(pickBest([slow, cellOf('b', [C(1)])])).toEqual({ kind: 'none', reason: 'low-completion' });
  });

  it('the lowest median among eligible models wins and returns its cell', () => {
    const a = cellOf('a', [C(30), C(30), C(30)]);
    const b = cellOf('b', [C(10), C(10), C(10)]);
    const best = pickBest([a, b]);
    expect(best).toEqual({ kind: 'best', model: 'b', cell: b });
  });

  it('a faster but ineligible model never wins', () => {
    const fastFew = cellOf('fast', [C(1), C(1)]); // n = 2
    const fastFlaky = cellOf('flaky', [C(1), C(1), C(1), ['F', 1], ['F', 1]]); // 60 %
    const steady = cellOf('steady', [C(50), C(50), C(50)]);
    const best = pickBest([fastFew, fastFlaky, steady]);
    expect(best.kind === 'best' && best.model).toBe('steady');
  });

  it('a single model pipeline can still have a best', () => {
    const only = cellOf('only', [C(5), C(6), C(7)]);
    expect(pickBest([only])).toEqual({ kind: 'best', model: 'only', cell: only });
  });

  it('ties on the median break by higher rate, then higher n, then model name', () => {
    const lowRate = cellOf('a-low-rate', [C(10), C(10), C(10), C(10), ['F', 1]]); // 0.8
    const highRate = cellOf('z-high-rate', [C(10), C(10), C(10)]); // 1.0
    const r1 = pickBest([lowRate, highRate]);
    expect(r1.kind === 'best' && r1.model).toBe('z-high-rate');

    const fewer = cellOf('a-fewer', [C(10), C(10), C(10)]);
    const more = cellOf('z-more', [C(10), C(10), C(10), C(10)]);
    const r2 = pickBest([fewer, more]);
    expect(r2.kind === 'best' && r2.model).toBe('z-more');

    const a = cellOf('a', [C(10), C(10), C(10)]);
    const b = cellOf('b', [C(10), C(10), C(10)]);
    expect((pickBest([b, a]) as { model: string }).model).toBe('a');
    expect((pickBest([a, b]) as { model: string }).model).toBe('a');
  });
});

describe('parity with the artboard rule (design/observatorio-carta/01)', () => {
  // Hand-built stage "s0". Artboard rule: n = COMPLETED steps, att = all steps, elig = n >= 3 && n/att >= 0.8,
  // best = lowest median among eligible; quantiles q(a,p) = a[lo] + (a[hi]-a[lo])*(i-lo), i = (len-1)*p.
  //  A: 10,20,30,40 s completed + 1 failed -> n 4, att 5, rate 0.8 (eligible), median 25 s, p25 17.5 s, p75 32.5 s
  //  B: 12,14,16 s completed               -> n 3, att 3, rate 1   (eligible), median 14 s, p25 13 s, p75 15 s
  //  C: 1,2 s completed                    -> n 2 (not enough), fastest of all but never best
  //  D: 5,6,7 s completed + 2 failed       -> n 3, att 5, rate 0.6 (not eligible), median 6 s
  const sec = (...s: number[]): StepSpec[] => s.map((x) => C(x * 1000));
  const runs = [
    ...runsFor('A', [...sec(10, 20, 30, 40), ['F', 1000]]),
    ...runsFor('B', sec(12, 14, 16)),
    ...runsFor('C', sec(1, 2)),
    ...runsFor('D', [...sec(5, 6, 7), ['F', 1000], ['F', 1000]]),
  ];
  const obs = obsOf(runs);
  const cells = ['A', 'B', 'C', 'D'].map((m) => cellStats(obs, 's0', m));

  it('matches the artboard cell numbers', () => {
    const [a, b, c, d] = cells;
    expect([a.n, a.observed, a.rate, a.median, a.p25, a.p75]).toEqual([4, 5, 0.8, 25_000, 17_500, 32_500]);
    expect([b.n, b.observed, b.rate, b.median, b.p25, b.p75]).toEqual([3, 3, 1, 14_000, 13_000, 15_000]);
    expect([c.n, c.median]).toEqual([2, 1500]);
    expect([d.n, d.observed, d.rate, d.median]).toEqual([3, 5, 0.6, 6000]);
    expect(cells.map(eligible)).toEqual([true, true, false, false]);
  });

  it('picks B (14 s, n = 3) like the artboard', () => {
    const best = pickBest(cells);
    expect(best.kind === 'best' && best.model).toBe('B');
    expect(best.kind === 'best' && best.cell.median).toBe(14_000);
    expect(best.kind === 'best' && best.cell.n).toBe(3);
  });

  it('the artboard period filter keeps runs with t >= now - N days (inclusive)', () => {
    const edge = toObservations([run('edge', 'A', NOW - 30 * DAY, [C(1)]), run('old', 'A', NOW - 30 * DAY - 1, [C(1)])]);
    const kept = filterObservations(edge, { pipelineId: 'dev', period: '30d', now: NOW });
    expect(kept.map((o: { runId: string }) => o.runId)).toEqual(['edge']);
  });
});

describe('timeDomain', () => {
  it('timeDomain is null for no observations and no explicit range', () => {
    expect(timeDomain([])).toBeNull();
  });

  it('defaults to one day before the first observation up to the last one (artboard "all" rule)', () => {
    const obs = toObservations([run('a', 'm', 10 * DAY, [C(1)]), run('b', 'm', 20 * DAY, [C(1)])]);
    expect(timeDomain(obs)).toEqual({ fromMs: 9 * DAY, toMs: 20 * DAY });
  });

  it('an explicit range wins (period start .. now), even with no observations', () => {
    expect(timeDomain([], { fromMs: NOW - 7 * DAY, toMs: NOW })).toEqual({ fromMs: NOW - 7 * DAY, toMs: NOW });
  });

  it('a degenerate range is widened to one day so the axis never divides by zero', () => {
    const d = timeDomain(toObservations([run('a', 'm', 5 * DAY, [C(1)])]));
    expect(d && d.toMs - d.fromMs).toBe(DAY);
  });
});

describe('durationDomain / durationTicks', () => {
  it('is null when there is nothing to scale', () => {
    expect(durationDomain([])).toBeNull();
    expect(durationDomain(obsOf([run('a', 'm', NOW, [C(0)])]))).toBeNull();
  });

  it('covers the longest observation, failed or cancelled ones included (artboard ymax rule)', () => {
    const domain = durationDomain(obsOf([run('a', 'm', NOW, [C(3000), ['F', 17_000]])]));
    expect(domain && domain.maxMs).toBeGreaterThanOrEqual(17_000);
    expect(domain && domain.stepMs).toBe(5000); // 17000 / 8 = 2125 -> next 1-2-5 step is 5000
    expect(domain && domain.maxMs).toBe(20_000);
  });

  it('accepts cells and uses their max', () => {
    const cell = cellOf('m', [C(1000), C(9000)]);
    const domain = durationDomain([cell]);
    expect(domain && domain.maxMs).toBeGreaterThanOrEqual(9000);
  });

  it('ticks start at 0, climb by the 1-2-5 step and are labelled with the shared axis format', () => {
    const domain = durationDomain(obsOf([run('a', 'm', NOW, [C(20_000)])]));
    expect(domain).not.toBeNull();
    const ticks = durationTicks(domain!);
    expect(ticks[0]).toEqual({ ms: 0, label: '0 s' });
    expect(ticks[ticks.length - 1].ms).toBe(domain!.maxMs);
    expect(ticks.every((t: { ms: number; label: string }) => /^\d+(\.\d+)? s$/.test(t.label))).toBe(true);
  });

  it('uses milliseconds under one second', () => {
    const domain = durationDomain(obsOf([run('a', 'm', NOW, [C(400)])]));
    expect(durationTicks(domain!)[0].label).toBe('0 ms');
  });
});

describe('bitacora', () => {
  const obs = toObservations([
    run('old', 'm', 1000, [C(1)]),
    run('new', 'm', 3000, [C(1), ['F', 1]]),
    run('mid', 'm', 2000, [C(1)]),
  ]);

  it('returns the latest N newest first, each with its run id', () => {
    const rows = bitacora(obs, 3);
    expect(rows.map((o: { runId: string }) => o.runId)).toEqual(['new', 'new', 'mid']);
    expect(rows[0].stepIndex).toBe(1); // within a run, the later stage is newer
  });

  it('returns everything when the limit exceeds the count, nothing for 0 or empty input', () => {
    expect(bitacora(obs, 99)).toHaveLength(4);
    expect(bitacora(obs, 0)).toEqual([]);
    expect(bitacora([], 5)).toEqual([]);
  });

  it('does not mutate its input', () => {
    const copy = [...obs];
    bitacora(obs, 2);
    expect(obs).toEqual(copy);
  });
});

describe('buildObservatory', () => {
  const dev = (id: string, model: string, t: number, steps: StepSpec[]) =>
    run(id, model, t, steps.map(([s, d], i) => [s, d, ['gen', 'rev'][i]] as StepSpec), 'dev');
  const runs = [
    dev('r1', 'qwen3:8b', NOW - 2 * DAY, [C(10_000), C(4000)]),
    dev('r2', 'qwen3:8b', NOW - 3 * DAY, [C(12_000), C(5000)]),
    dev('r3', 'qwen3:8b', NOW - 4 * DAY, [C(11_000), ['F', 3000]]),
    dev('r4', 'llama3.2:3b', NOW - 2 * DAY, [C(6000), C(3000)]),
    dev('r5', 'llama3.2:3b', NOW - 5 * DAY, [C(7000), C(3500)]),
    dev('r6', 'llama3.2:3b', NOW - 6 * DAY, [C(8000), C(3600)]),
    dev('old', 'qwen3:8b', NOW - 90 * DAY, [C(1000), C(1000)]),
    run('nosteps', 'qwen3:8b', NOW, undefined, 'dev'),
    run('bug1', 'qwen3:8b', NOW - DAY, [C(2000)], 'bug'),
  ];
  const build = (opts: Partial<{ pipelineId: string; period: '7d' | '30d' | 'all' }> = {}) =>
    buildObservatory(runs, { pipelineId: 'dev', period: '30d', now: NOW, ...opts });

  it('is "no-runs" for no runs and for runs without steps', () => {
    expect(buildObservatory([], { pipelineId: 'dev', period: '30d', now: NOW }).empty).toBe('no-runs');
    const ob = buildObservatory([run('a', 'm', NOW, undefined)], { pipelineId: 'dev', period: '30d', now: NOW });
    expect(ob.empty).toBe('no-runs');
    expect(ob.counts.observations).toBe(0);
    expect(ob.stages).toEqual([]);
    expect(ob.bitacora).toEqual([]);
  });

  it('is "no-period-data" when the pipeline has history but nothing in the period', () => {
    const ob = buildObservatory([run('a', 'm', NOW - 60 * DAY, [C(1)])], { pipelineId: 'dev', period: '7d', now: NOW });
    expect(ob.empty).toBe('no-period-data');
    expect(ob.lastObservationAt).toBe(NOW - 60 * DAY); // the empty state can say when the last one was
    expect(ob.counts.observations).toBe(0);
  });

  it('exposes stages, models, cells, best per stage, domains, bitácora and counts', () => {
    const ob = build();
    expect(ob.empty).toBe('ok');
    expect(ob.stages.map((s: { stepId: string }) => s.stepId)).toEqual(['gen', 'rev']);
    expect(ob.models.map((m: { model: string }) => m.model)).toEqual(['llama3.2:3b', 'qwen3:8b']); // 6 observations each: tie by name
    expect(ob.counts).toEqual({ observations: 12, runs: 6 });
    expect(ob.lastObservationAt).toBe(NOW - 2 * DAY);

    const gen = ob.rows[0];
    expect(gen.stage.stepId).toBe('gen');
    expect(gen.cells.map((c: { model: string; n: number }) => [c.model, c.n])).toEqual([['llama3.2:3b', 3], ['qwen3:8b', 3]]);
    expect(gen.best).toMatchObject({ kind: 'best', model: 'llama3.2:3b' });
    // rev: qwen3 has 2/3 completed (66 %) -> not eligible, llama wins
    expect(ob.rows[1].cells[1].rate).toBeCloseTo(2 / 3, 10);
    expect(ob.rows[1].best).toMatchObject({ kind: 'best', model: 'llama3.2:3b' });

    expect(ob.time).not.toBeNull();
    expect(ob.duration && ob.duration.maxMs).toBeGreaterThanOrEqual(12_000);
    expect(ob.bitacora).toHaveLength(7);
    expect(ob.bitacora[0].createdAt).toBeGreaterThanOrEqual(ob.bitacora[1].createdAt);
  });

  it('respects the period and pipeline filters', () => {
    expect(build({ period: 'all' }).counts.observations).toBe(14);
    expect(build({ period: '7d' }).counts.observations).toBe(12);
    expect(build({ pipelineId: 'bug' }).counts.observations).toBe(1);
  });

  it('model indices come from the whole history of the pipeline, so they do not change with the period', () => {
    const idx = (period: '7d' | '30d' | 'all') =>
      Object.fromEntries(build({ period }).models.map((m: { model: string; index: number }) => [m.model, m.index]));
    expect(idx('30d')).toEqual({ 'llama3.2:3b': 0, 'qwen3:8b': 1 });
    expect(idx('all')).toEqual(idx('30d'));
  });

  it('a pipeline with a single model works end to end', () => {
    const ob = buildObservatory(
      [dev('a', 'only', NOW - DAY, [C(1000), C(2000)]), dev('b', 'only', NOW - 2 * DAY, [C(1500), C(2500)]), dev('c', 'only', NOW - 3 * DAY, [C(1200), C(2200)])],
      { pipelineId: 'dev', period: '30d', now: NOW },
    );
    expect(ob.models).toHaveLength(1);
    expect(ob.rows.every((r: { best: { kind: string } }) => r.best.kind === 'best')).toBe(true);
  });

  it('honours the bitácora limit option', () => {
    expect(buildObservatory(runs, { pipelineId: 'dev', period: 'all', now: NOW, bitacoraLimit: 3 }).bitacora).toHaveLength(3);
  });
});

describe('display helpers of the page', () => {
  // Local-time constructors: the helpers format in the viewer's time zone, like the artboard.
  const at = new Date(2026, 4, 14, 8, 5).getTime();

  it('formats days and times with the artboard abbreviations, whatever the ICU locale data', () => {
    expect(formatDay(at)).toBe('14 may');
    expect(formatDayYear(at)).toBe('14 may 2026');
    expect(formatDateTime(at)).toBe('14 may 08:05');
    expect(formatDay(new Date(2026, 8, 1).getTime())).toBe('1 sep');
  });

  it('formats a rate as a whole percent with a space before the sign', () => {
    expect(formatPercent(0.8)).toBe('80 %');
    expect(formatPercent(2 / 3)).toBe('67 %');
    expect(formatPercent(0)).toBe('0 %');
  });

  it('identifies an observation by run and stage', () => {
    const [o] = toObservations([run('r1', 'm', NOW, [['C', 1000, 'a']])]);
    expect(observationKey(o)).toBe('r1:a');
  });

  it('words the three reasons for no "Mejor" as the artboard does', () => {
    expect(noBestText('insufficient')).toBe('n<3: insuficiente');
    expect(noBestText('low-completion')).toBe('Ninguno llega a 80 %');
    expect(noBestText('no-data')).toBe('Sin datos');
  });

  it('cuts long run ids to 8 characters and keeps short ones', () => {
    expect(shortRunId('run-0001')).toBe('run-0001');
    expect(shortRunId('3f2a9c1e-77aa-4b1d-9d0e-aaaaaaaaaaaa')).toBe('3f2a9c1e');
    expect(shortRunId('l1')).toBe('l1');
  });
});

describe('answer sentence of a stage (S9, L15)', () => {
  const cell = (model: string, specs: StepSpec[]) => cellOf(model, specs);
  const slow = cell('gemma3:4b', [C(15000), C(15600), C(16000), C(15500)]); // eligible, median 15.55 s
  const fast = cell('llama3.2:3b', [C(11000), C(11600), C(12000), ['F', 500]]); // n=3, 75 % → excluded, median 11.6 s

  it('says "Mejor" with the median and n of the winner, and no clause when nobody faster was excluded', () => {
    const cells = [slow, cell('qwen3:8b', [C(20000), C(21000), C(22000)])];
    const s = bestSentence(pickBest(cells), cells);
    expect(s).toMatchObject({ kind: 'best', model: 'gemma3:4b', median: '15.6 s', n: 4, excluded: null });
    expect(s.text).toBe('Mejor: gemma3:4b · 15.6 s · n=4');
  });

  it('adds the gray clause when a faster model with n ≥ 3 was excluded for completing under 80 %', () => {
    const cells = [slow, fast];
    expect(fasterExcluded(cells, slow)).toBe(fast);
    const s = bestSentence(pickBest(cells), cells);
    expect(s).toMatchObject({ kind: 'best', model: 'gemma3:4b', excluded: { model: 'llama3.2:3b', text: 'llama3.2:3b es más rápido, pero completa <80 %' } });
    expect(s.text).toBe('Mejor: gemma3:4b · 15.6 s · n=4 · llama3.2:3b es más rápido, pero completa <80 %');
  });

  it('ignores excluded models that are slower, or that have n < 3', () => {
    const slower = cell('qwen3:8b', [C(30000), C(31000), C(32000), ['F', 500]]); // n=3, 75 %, but slower
    const tiny = cell('tiny', [C(1000), C(1100)]); // faster but n=2
    expect(fasterExcluded([slow, slower, tiny], slow)).toBeNull();
  });

  it('names the fastest excluded model when several qualify', () => {
    const other = cell('qwen3:8b', [C(9000), C(9500), C(9800), ['F', 500]]); // median 9.5 s
    expect(fasterExcluded([slow, fast, other], slow)?.model).toBe('qwen3:8b');
  });

  it('words the two "no winner" cases', () => {
    const few = [cell('a', [C(1000), C(2000)]), cell('b', [C(1000)])];
    expect(bestSentence(pickBest(few), few)).toEqual({ kind: 'none', text: 'Sin ganador: pocas ejecuciones (n<3)' });
    const low = [fast];
    expect(bestSentence(pickBest(low), low)).toEqual({ kind: 'none', text: 'Sin ganador: ninguno llega a 80 % completadas' });
    expect(bestSentence({ kind: 'none', reason: 'no-data' }, [])).toEqual({ kind: 'none', text: 'Sin datos' });
  });

  it('formats seconds without unit (one decimal) and ranges with an en dash', () => {
    expect(formatSecondsPlain(13_640)).toBe('13.6');
    expect(formatSecondsPlain(862)).toBe('0.9');
    expect(formatSecondsPlain(null)).toBe('—');
    expect(formatSecondsRange(10_500, 14_240)).toBe('10.5–14.2');
    expect(formatSecondsRange(null, 14_240)).toBe('—');
  });
});

describe('tooltip placement (S9)', () => {
  const viewport = { width: 1000, height: 600 };
  const size = { width: 200, height: 80 };
  const anchor = (left: number, top: number) => ({ left, top, right: left + 10, bottom: top + 10 });

  it('places the tooltip above the mark, centred, when there is room', () => {
    expect(placeTooltip(anchor(500, 300), size, viewport)).toEqual({ x: 405, y: 214, placement: 'above' });
  });

  it('flips below the mark near the top edge', () => {
    expect(placeTooltip(anchor(500, 40), size, viewport)).toEqual({ x: 405, y: 56, placement: 'below' });
  });

  it('keeps the tooltip inside the viewport horizontally and vertically', () => {
    expect(placeTooltip(anchor(2, 300), size, viewport).x).toBe(8);
    expect(placeTooltip(anchor(990, 300), size, viewport).x).toBe(1000 - 200 - 8);
    expect(placeTooltip(anchor(500, 590), size, viewport).y).toBeLessThanOrEqual(600 - 80 - 8);
  });
});

describe('trend of a model in a stage (S12, artboard 02 `compute`)', () => {
  const series = (...ms: number[]) => cellSeries(obsOf(runsFor('m', ms.map(C))), 's0', 'm');

  it('needs at least 4 completed steps: the boundary is 3 → null, 4 → a number', () => {
    expect(MIN_TREND_SAMPLES).toBe(4);
    expect(trendDelta(series(1000, 2000, 3000))).toBeNull();
    expect(trendDelta(series(1000, 2000, 3000, 4000))).not.toBeNull();
    expect(trendDelta([])).toBeNull();
  });

  it('is the median of the recent half minus the median of the earlier half, in time order', () => {
    // 4 steps: earlier half [10, 20] → 15 s, recent half [8, 6] → 7 s: it got faster by 8 s.
    expect(trendDelta(series(10_000, 20_000, 8000, 6000))).toBe(-8000);
    // 5 steps: h = floor(5/2) = 2 → the recent half takes the extra one: [3 s, 9 s, 7 s] → 7 s vs [1 s, 3 s] → 2 s.
    expect(trendDelta(series(1000, 3000, 3000, 9000, 7000))).toBe(5000);
  });

  it('orders by creation time whatever the input order, and counts only COMPLETED steps', () => {
    const runs = [
      run('d', 'm', NOW - 1 * DAY, [C(6000)]),
      run('a', 'm', NOW - 4 * DAY, [C(10_000)]),
      run('x', 'm', NOW - 3.5 * DAY, [['F', 99_000]]),
      run('c', 'm', NOW - 2 * DAY, [C(8000)]),
      run('b', 'm', NOW - 3 * DAY, [C(20_000)]),
      run('y', 'm', NOW - 2.5 * DAY, [['X', 1]]),
    ];
    const cell = cellSeries(obsOf(runs), 's0', 'm');
    expect(cell.map((o) => o.runId)).toEqual(['a', 'x', 'b', 'y', 'c', 'd']);
    expect(trendDelta(cell)).toBe(-8000);
    expect(trendDelta([...cell].reverse())).toBe(-8000);
  });

  it('a failed or cancelled step does not count toward the 4 needed', () => {
    const cell = cellSeries(obsOf(runsFor('m', [C(1000), C(2000), C(3000), ['F', 500], ['X', 400]])), 's0', 'm');
    expect(trendDelta(cell)).toBeNull();
  });

  it('formats the change in seconds with a sign, "—" when there is none and no sign at zero', () => {
    expect(formatDelta(1234)).toBe('+1.2 s');
    expect(formatDelta(-8000)).toBe('−8.0 s');
    expect(formatDelta(0)).toBe('0.0 s');
    expect(formatDelta(40)).toBe('0.0 s');
    expect(formatDelta(null)).toBe('—');
    expect(TREND_TITLE).toBe('Cambio: mediana reciente menos mediana anterior');
  });

  it('the time axis of the trend line runs from the period start (or a day before the first run) to now', () => {
    const obs = obsOf([run('a', 'm', NOW - 10 * DAY, [C(1)])]);
    expect(trendDomain(obs, '30d', NOW)).toEqual({ fromMs: NOW - 30 * DAY, toMs: NOW });
    expect(trendDomain(obs, '7d', NOW)).toEqual({ fromMs: NOW - 7 * DAY, toMs: NOW });
    expect(trendDomain(obs, 'all', NOW)).toEqual({ fromMs: NOW - 11 * DAY, toMs: NOW });
    expect(trendDomain([], '30d', NOW)).toBeNull();
  });
});

describe('race rows (S12)', () => {
  it('orders models: eligible by median, then under 80 % by median, then n<3 by observed count, then name', () => {
    const fast = cellOf('fast', [C(1000), C(1100), C(1200)]);
    const slow = cellOf('slow', [C(9000), C(9100), C(9200)]);
    const low = cellOf('low', [C(500), C(600), C(700), ['F', 1]]); // 75 %: not eligible, fastest median
    const few = cellOf('few', [C(100)]);
    const fewer = cellOf('fewer', [C(100), ['F', 1]]);
    expect(raceOrder([few, slow, low, fewer, fast]).map((c) => c.model)).toEqual(['fast', 'slow', 'low', 'fewer', 'few']);
    expect(raceOrder([])).toEqual([]);
  });

  it('flags a completion rate under 80 % (80 % itself is fine) and ignores empty cells', () => {
    expect(lowCompletion(cellOf('a', [C(1), C(1), C(1), C(1), ['F', 1]]))).toBe(false); // 4/5 = 80 %
    expect(lowCompletion(cellOf('a', [C(1), C(1), C(1), ['F', 1]]))).toBe(true); // 75 %
    expect(lowCompletion(cellOf('a', []))).toBe(false);
  });

  it('puts the unit only on the last tick of the shared 0–N s axis (1-2-5 steps)', () => {
    const domain = durationDomain(obsOf([run('a', 'm', NOW, [C(23_000)])]))!;
    const ticks = axisTicks(domain);
    expect(ticks.map((t) => t.label)).toEqual(['0', '5', '10', '15', '20', '25 s']);
    expect(ticks[ticks.length - 1].ms).toBe(domain.maxMs);
    expect(axisTicks(durationDomain(obsOf([run('a', 'm', NOW, [C(400)])]))!).map((t) => t.label)).toEqual(['0', '50', '100', '150', '200', '250', '300', '350', '400 ms']);
  });

  it('stacks points that would overlap on a row into levels 0, −6, +6, −12 px, deterministically', () => {
    expect(stackLevels([100, 300, 500])).toEqual([0, 0, 0]);
    // Four points within 11 px of each other take the four levels in order of x.
    expect(stackLevels([100, 103, 106, 109])).toEqual([0, -6, 6, -12]);
    // The input order does not matter: the result follows the input positions.
    expect(stackLevels([109, 100, 106, 103])).toEqual([-12, 0, 6, -6]);
    // A fifth crowded point falls back to level 0.
    expect(stackLevels([100, 101, 102, 103, 104])[4]).toBe(0);
    // Far enough apart (>= 11 px) they share a level again.
    expect(stackLevels([100, 111])).toEqual([0, 0]);
    expect(stackLevels([])).toEqual([]);
  });
});
