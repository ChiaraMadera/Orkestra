import { describe, expect, it } from 'vitest';
import { RunSummaryDto } from '../models/api.models';
import {
  agentTargetId,
  formatAxisTick,
  layoutStages,
  median,
  percentOf,
  scaleDomain,
  stageMedians,
} from './latency';

/** Pure latency math behind the waterfall (S1, S2): medians, time-scale domain and offsets. */

function run(
  id: string,
  pipelineId: string,
  steps: { stepId: string; agentId: string; status: string; durationMs: number }[] | undefined,
): RunSummaryDto {
  return {
    id,
    pipelineId,
    pipelineName: 'P',
    model: 'm',
    status: 'COMPLETED',
    totalDurationMs: 0,
    stepCount: steps?.length ?? 0,
    createdAt: '2026-01-10T12:00:00Z',
    steps: steps?.map((s, stepIndex) => ({ stepIndex, displayName: s.stepId, ...s })) as RunSummaryDto['steps'],
  };
}

const GEN = { stepId: 'generate-code', agentId: 'code-generator' };
const REV = { stepId: 'review-code', agentId: 'code-reviewer' };

describe('median', () => {
  it('returns null for no values', () => {
    expect(median([])).toBeNull();
  });

  it('returns the middle value of an odd count, regardless of order', () => {
    expect(median([30, 10, 20])).toBe(20);
    expect(median([7])).toBe(7);
  });

  it('returns the mean of the two middle values of an even count', () => {
    expect(median([40, 10, 30, 20])).toBe(25);
    expect(median([1, 2])).toBe(1.5);
  });

  it('does not mutate its input', () => {
    const values = [3, 1, 2];
    median(values);
    expect(values).toEqual([3, 1, 2]);
  });
});

describe('stageMedians', () => {
  const runs = [
    run('r1', 'dev', [
      { ...GEN, status: 'COMPLETED', durationMs: 1000 },
      { ...REV, status: 'COMPLETED', durationMs: 500 },
    ]),
    run('r2', 'dev', [
      { ...GEN, status: 'COMPLETED', durationMs: 3000 },
      { ...REV, status: 'FAILED', durationMs: 9999 },
    ]),
    run('r3', 'dev', [{ ...GEN, status: 'CANCELLED', durationMs: 8888 }]),
    run('r4', 'other', [{ ...GEN, status: 'COMPLETED', durationMs: 7777 }]),
    run('r5', 'dev', undefined),
    run('r6', 'dev', [{ stepId: 'generate-code', agentId: 'someone-else', status: 'COMPLETED', durationMs: 6666 }]),
  ];

  it('uses only COMPLETED steps of the same target, matched by stepId and agentId', () => {
    expect(stageMedians(runs, 'dev', [GEN, REV], null)).toEqual([
      { medianMs: 2000, samples: 2 },
      { medianMs: 500, samples: 1 },
    ]);
  });

  it('excludes the current run from the previous runs', () => {
    expect(stageMedians(runs, 'dev', [GEN, REV], 'r1')).toEqual([
      { medianMs: 3000, samples: 1 },
      { medianMs: null, samples: 0 },
    ]);
  });

  it('reports no median when there are no previous runs or no breakdown', () => {
    expect(stageMedians([], 'dev', [GEN], null)).toEqual([{ medianMs: null, samples: 0 }]);
    expect(stageMedians([run('x', 'dev', undefined)], 'dev', [GEN], null)).toEqual([
      { medianMs: null, samples: 0 },
    ]);
  });

  it('rounds the median to whole milliseconds', () => {
    const odd = [
      run('a', 'dev', [{ ...GEN, status: 'COMPLETED', durationMs: 100 }]),
      run('b', 'dev', [{ ...GEN, status: 'COMPLETED', durationMs: 101 }]),
    ];
    expect(stageMedians(odd, 'dev', [GEN], null)).toEqual([{ medianMs: 101, samples: 2 }]);
  });

  it('builds the agent target id the backend stores for single-agent runs', () => {
    expect(agentTargetId('code-generator')).toBe('agent:code-generator');
  });
});

describe('scaleDomain', () => {
  it('returns null when nothing has a duration yet', () => {
    expect(scaleDomain(0)).toBeNull();
    expect(scaleDomain(-5)).toBeNull();
    expect(scaleDomain(Number.NaN)).toBeNull();
  });

  it('rounds the end up to a 1-2-5 step with at most 8 intervals', () => {
    expect(scaleDomain(27833)).toEqual({
      maxMs: 30000,
      stepMs: 5000,
      ticks: [0, 5000, 10000, 15000, 20000, 25000, 30000],
    });
    expect(scaleDomain(2500)).toEqual({ maxMs: 2500, stepMs: 500, ticks: [0, 500, 1000, 1500, 2000, 2500] });
    expect(scaleDomain(1200)).toEqual({
      maxMs: 1200,
      stepMs: 200,
      ticks: [0, 200, 400, 600, 800, 1000, 1200],
    });
  });

  it('never uses a step below 1 ms', () => {
    expect(scaleDomain(3)).toEqual({ maxMs: 3, stepMs: 1, ticks: [0, 1, 2, 3] });
  });
});

describe('percentOf and formatAxisTick', () => {
  const domain = () => scaleDomain(2500)!;

  it('maps milliseconds onto 0–100 % of the domain, clamped', () => {
    expect(percentOf(0, domain())).toBe(0);
    expect(percentOf(1250, domain())).toBe(50);
    expect(percentOf(2500, domain())).toBe(100);
    expect(percentOf(9000, domain())).toBe(100);
    expect(percentOf(-1, domain())).toBe(0);
  });

  it('labels ticks in seconds when the domain reaches a second, else in ms', () => {
    expect(formatAxisTick(0, domain())).toBe('0 s');
    expect(formatAxisTick(500, domain())).toBe('0.5 s');
    expect(formatAxisTick(2000, domain())).toBe('2 s');
    expect(formatAxisTick(400, scaleDomain(800)!)).toBe('400 ms');
  });
});

describe('layoutStages', () => {
  it('places measured stages back to back on a shared scale with their median ghosts', () => {
    const layout = layoutStages(
      [
        { status: 'COMPLETED', durationMs: 1200, medianMs: 1000 },
        { status: 'FAILED', durationMs: 300, medianMs: null },
      ],
      { runningElapsedMs: null, projectPending: false },
    );
    expect(layout).toEqual([
      { startMs: 0, barMs: 1200, live: false, ghostMs: 1000, endMs: 1200 },
      { startMs: 1200, barMs: 300, live: false, ghostMs: null, endMs: 1500 },
    ]);
  });

  it('grows the running bar with the elapsed time and projects pending stages after its median', () => {
    const layout = layoutStages(
      [
        { status: 'COMPLETED', durationMs: 1000, medianMs: 900 },
        { status: 'RUNNING', durationMs: null, medianMs: 2000 },
        { status: 'PENDING', durationMs: null, medianMs: 700 },
      ],
      { runningElapsedMs: 500, projectPending: true },
    );
    expect(layout).toEqual([
      { startMs: 0, barMs: 1000, live: false, ghostMs: 900, endMs: 1000 },
      { startMs: 1000, barMs: 500, live: true, ghostMs: 2000, endMs: 3000 },
      { startMs: 3000, barMs: null, live: false, ghostMs: 700, endMs: 3700 },
    ]);
  });

  it('projects from the elapsed time once the running stage exceeds its median', () => {
    const layout = layoutStages(
      [
        { status: 'RUNNING', durationMs: null, medianMs: 400 },
        { status: 'PENDING', durationMs: null, medianMs: null },
      ],
      { runningElapsedMs: 900, projectPending: true },
    );
    expect(layout[1]).toEqual({ startMs: 900, barMs: null, live: false, ghostMs: null, endMs: 900 });
  });

  it('shows no ghosts for stages that will not run once the run has ended', () => {
    const layout = layoutStages(
      [
        { status: 'CANCELLED', durationMs: null, medianMs: 1000 },
        { status: 'PENDING', durationMs: null, medianMs: 700 },
      ],
      { runningElapsedMs: null, projectPending: false },
    );
    expect(layout).toEqual([
      { startMs: 0, barMs: null, live: false, ghostMs: null, endMs: 0 },
      { startMs: 0, barMs: null, live: false, ghostMs: null, endMs: 0 },
    ]);
  });

  it('forecasts every stage from the medians before the first run of the session', () => {
    const layout = layoutStages(
      [
        { status: 'PENDING', durationMs: null, medianMs: 1000 },
        { status: 'PENDING', durationMs: null, medianMs: 500 },
      ],
      { runningElapsedMs: null, projectPending: true },
    );
    expect(layout.map((l) => [l.startMs, l.ghostMs, l.endMs])).toEqual([
      [0, 1000, 1000],
      [1000, 500, 1500],
    ]);
  });
});
