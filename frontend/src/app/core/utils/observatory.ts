import { ExecutionStatus, RunSummaryDto } from '../models/api.models';
import { formatSeconds } from './formatters';
import { ScaleDomain, formatAxisTick, scaleDomain } from './latency';

/**
 * Pure, framework-free helpers for the Observatorio (S4, S12). Vocabulary: every persisted step of a
 * run is an OBSERVATION, every model an INSTRUMENT, every pipeline stage (`stepId`) a STAGE with one
 * "carrera" (race) row per model. The rules mirror the artboard
 * `design/orkestra-conceptos/02-columna-observatorio.html` (`compute`, `bestText`, the period filter,
 * the trend and the scales).
 */

export type Period = '7d' | '30d' | 'all';

const DAY_MS = 86_400_000;
const PERIOD_DAYS: Record<Exclude<Period, 'all'>, number> = { '7d': 7, '30d': 30 };

/** Minimum COMPLETED steps a model needs in a stage to compete for "Mejor". */
export const MIN_SAMPLES = 3;
/** Minimum completed / observed ratio (80 %) to compete for "Mejor". */
export const MIN_RATE = 0.8;
/** Number of model hues/shapes the page has (`--model-1..5`, ○ □ △ ◇ ⬡); indices wrap beyond it. */
export const MODEL_SLOTS = 5;
/** Default number of rows of the Bitácora (artboard shows 7). */
export const DEFAULT_BITACORA_LIMIT = 7;

/** One persisted step of one run. */
export interface Observation {
  runId: string;
  /** Run creation time, epoch ms. */
  createdAt: number;
  pipelineId: string;
  pipelineName: string;
  model: string;
  stepIndex: number;
  stepId: string;
  agentId: string;
  displayName: string;
  status: ExecutionStatus;
  durationMs: number;
}

/** One band of the chart: a stage of a pipeline. */
export interface Stage {
  stepId: string;
  agentId: string;
  name: string;
  stepIndex: number;
}

/** Statistics of one stage × model cell. Quantiles use only COMPLETED durations. */
export interface CellStats {
  model: string;
  stageId: string;
  /** Every persisted step of the cell (completed + failed + cancelled). */
  observed: number;
  completed: number;
  failed: number;
  cancelled: number;
  /** Sample size of the median: the COMPLETED steps. */
  n: number;
  /** completed / observed; 0 when nothing was observed. */
  rate: number;
  median: number | null;
  p25: number | null;
  p75: number | null;
  min: number | null;
  max: number | null;
  /** Newest observation of the cell (any status), epoch ms. */
  lastAt: number | null;
}

export type BestResult =
  | { kind: 'best'; model: string; cell: CellStats }
  | { kind: 'none'; reason: 'insufficient' | 'low-completion' | 'no-data' };

/** A time axis, epoch ms. */
export interface TimeDomain {
  fromMs: number;
  toMs: number;
}

export interface DurationTick {
  ms: number;
  label: string;
}

/**
 * One observation per persisted step. A run without `steps` yields none; a run whose `createdAt`
 * is not a valid date is skipped (it cannot be placed on the time axis).
 */
export function toObservations(runs: readonly RunSummaryDto[]): Observation[] {
  return runs.flatMap((run) => {
    const createdAt = Date.parse(run.createdAt);
    if (Number.isNaN(createdAt)) {
      return [];
    }
    return (run.steps ?? []).map((step) => ({
      runId: run.id,
      createdAt,
      pipelineId: run.pipelineId,
      pipelineName: run.pipelineName,
      model: run.model,
      stepIndex: step.stepIndex,
      stepId: step.stepId,
      agentId: step.agentId,
      displayName: step.displayName,
      status: step.status,
      durationMs: step.durationMs,
    }));
  });
}

/**
 * Observations of `pipelineId` inside the period. The window start is INCLUSIVE
 * (`createdAt >= now - N days`, like the artboard); there is no upper bound. `now` is injected.
 */
export function filterObservations(
  obs: readonly Observation[],
  options: { pipelineId: string; period: Period; now: number },
): Observation[] {
  const start = options.period === 'all' ? null : options.now - PERIOD_DAYS[options.period] * DAY_MS;
  return obs.filter((o) => o.pipelineId === options.pipelineId && (start === null || o.createdAt >= start));
}

/** Newest `createdAt` (epoch ms), or `null` for no observations. */
export function lastObservationAt(obs: readonly Observation[]): number | null {
  return obs.reduce<number | null>((last, o) => (last === null || o.createdAt > last ? o.createdAt : last), null);
}

/** Stages ordered by `stepIndex`, one per `stepId`; the name comes from `displayName`. */
export function stageList(obs: readonly Observation[]): Stage[] {
  const byId = new Map<string, Stage>();
  for (const o of obs) {
    const known = byId.get(o.stepId);
    if (!known || o.stepIndex < known.stepIndex) {
      byId.set(o.stepId, { stepId: o.stepId, agentId: o.agentId, name: o.displayName, stepIndex: o.stepIndex });
    }
  }
  return [...byId.values()].sort((a, b) => a.stepIndex - b.stepIndex || a.stepId.localeCompare(b.stepId));
}

/** Models ordered by observation count (desc), then by name. */
export function modelList(obs: readonly Observation[]): string[] {
  const counts = new Map<string, number>();
  for (const o of obs) {
    counts.set(o.model, (counts.get(o.model) ?? 0) + 1);
  }
  return [...counts.keys()].sort((a, b) => counts.get(b)! - counts.get(a)! || compareText(a, b));
}

/**
 * Stable index of `model` among the SORTED distinct names of `allModels` (0, 1, 2, …), so the
 * same model keeps its hue and shape whatever the input order. `-1` when absent. The page maps it
 * to `--model-1..3` and ○ □ △ with `index % MODEL_SLOTS` (beyond 3 it wraps).
 */
export function modelIndex(model: string, allModels: readonly string[]): number {
  return [...new Set(allModels)].sort(compareText).indexOf(model);
}

/** Linear-interpolation quantile (R type 7) of an ascending array; `null` when empty. */
function quantile(sorted: readonly number[], p: number): number | null {
  if (sorted.length === 0) {
    return null;
  }
  const pos = (sorted.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Stats of the cell `stageId` × `model`. `observed` counts every step; `n`, the median, the
 * quartiles (linear interpolation, type 7: position `(n - 1) · p`) and min/max use COMPLETED
 * durations only, so failed and cancelled steps never enter them. Those are `null` when n = 0.
 */
export function cellStats(obs: readonly Observation[], stageId: string, model: string): CellStats {
  const cell = obs.filter((o) => o.stepId === stageId && o.model === model);
  const durations = cell
    .filter((o) => o.status === 'COMPLETED')
    .map((o) => o.durationMs)
    .sort((a, b) => a - b);
  const n = durations.length;
  return {
    model,
    stageId,
    observed: cell.length,
    completed: n,
    failed: cell.filter((o) => o.status === 'FAILED').length,
    cancelled: cell.filter((o) => o.status === 'CANCELLED').length,
    n,
    rate: cell.length === 0 ? 0 : n / cell.length,
    median: quantile(durations, 0.5),
    p25: quantile(durations, 0.25),
    p75: quantile(durations, 0.75),
    min: n === 0 ? null : durations[0],
    max: n === 0 ? null : durations[n - 1],
    lastAt: lastObservationAt(cell),
  };
}

/** Competes for "Mejor": n ≥ 3 completed steps and ≥ 80 % of the observed steps completed. */
export function eligible(cell: CellStats): boolean {
  // Integer comparison (completed / observed >= 4 / 5) avoids float noise at exactly 80 %.
  return cell.n >= MIN_SAMPLES && cell.completed * 5 >= cell.observed * 4;
}

/**
 * S4: among the eligible models the lowest median wins; ties break by higher rate, then higher n,
 * then model name. Otherwise `none`: `no-data` (nothing observed), `insufficient` (no model with
 * n ≥ 3) or `low-completion` (some model has n ≥ 3 but none reaches 80 %). Never an invented score.
 */
export function pickBest(cells: readonly CellStats[]): BestResult {
  if (cells.every((c) => c.observed === 0)) {
    return { kind: 'none', reason: 'no-data' };
  }
  const candidates = cells.filter(eligible).sort(
    (a, b) => a.median! - b.median! || b.rate - a.rate || b.n - a.n || compareText(a.model, b.model),
  );
  if (candidates.length > 0) {
    return { kind: 'best', model: candidates[0].model, cell: candidates[0] };
  }
  return { kind: 'none', reason: cells.some((c) => c.n >= MIN_SAMPLES) ? 'low-completion' : 'insufficient' };
}

/**
 * Time axis. Without `range` it spans one day before the first observation up to the last one
 * (the artboard rule for "all"); with `range` (period start … now) that wins. `null` when there is
 * nothing to span. A zero-width range is widened to one day.
 */
export function timeDomain(obs: readonly Observation[], range?: TimeDomain): TimeDomain | null {
  let fromMs: number;
  let toMs: number;
  if (range) {
    ({ fromMs, toMs } = range);
  } else if (obs.length === 0) {
    return null;
  } else {
    fromMs = Math.min(...obs.map((o) => o.createdAt)) - DAY_MS;
    toMs = Math.max(...obs.map((o) => o.createdAt));
  }
  return toMs > fromMs ? { fromMs, toMs } : { fromMs, toMs: fromMs + DAY_MS };
}

/**
 * Duration axis covering the longest step (failed and cancelled ones are drawn too, as in the
 * artboard) with a 1-2-5 step, reusing `scaleDomain`. Accepts observations or cells (their `max`).
 * `null` when there is nothing to scale.
 */
export function durationDomain(items: readonly (Observation | CellStats)[], maxIntervals = 8): ScaleDomain | null {
  const longest = items.reduce((max, item) => {
    const value = 'durationMs' in item ? item.durationMs : (item.max ?? 0);
    return Math.max(max, value);
  }, 0);
  return scaleDomain(longest, maxIntervals);
}

/** Ticks of a duration domain with their axis label (`formatAxisTick`: seconds from 1 s, else ms). */
export function durationTicks(domain: ScaleDomain): DurationTick[] {
  return domain.ticks.map((ms) => ({ ms, label: formatAxisTick(ms, domain) }));
}

/** Display string of a duration or median (`formatSeconds`: `"14.0 s"`, `"862 ms"`, `"—"`). */
export function formatDuration(ms: number | null): string {
  return formatSeconds(ms);
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const pad2 = (n: number): string => String(n).padStart(2, '0');

/** `"14 may"` (viewer's time zone; fixed abbreviations, like the artboard, whatever the ICU data). */
export function formatDay(ms: number): string {
  const d = new Date(ms);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

/** `"14 may 2026"`. */
export function formatDayYear(ms: number): string {
  return `${formatDay(ms)} ${new Date(ms).getFullYear()}`;
}

/** `"14 may 18:41"`. */
export function formatDateTime(ms: number): string {
  const d = new Date(ms);
  return `${formatDay(ms)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Whole percent with a space before the sign: `0.8` → `"80 %"`. */
export function formatPercent(rate: number): string {
  return `${Math.round(rate * 100)} %`;
}

/** Stable identity of an observation (one step of one run): `"<runId>:<stepId>"`. */
export function observationKey(o: Pick<Observation, 'runId' | 'stepId'>): string {
  return `${o.runId}:${o.stepId}`;
}

/** Why a stage has no "Mejor", as the artboard words it. */
export function noBestText(reason: 'insufficient' | 'low-completion' | 'no-data'): string {
  return reason === 'insufficient' ? 'n<3: insuficiente' : reason === 'low-completion' ? 'Ninguno llega a 80 %' : 'Sin datos';
}

/** Run id as the tables show it: ids longer than 8 characters are cut (the full id stays in a `title`). */
export function shortRunId(id: string): string {
  return id.length > 8 ? id.slice(0, 8) : id;
}

/** The latest `limit` observations, newest first (a later stage of the same run counts as newer). */
export function bitacora(obs: readonly Observation[], limit: number): Observation[] {
  return [...obs]
    .sort((a, b) => b.createdAt - a.createdAt || b.stepIndex - a.stepIndex || compareText(b.runId, a.runId))
    .slice(0, Math.max(0, limit));
}

/**
 * The fastest model of the stage that has n ≥ 3 and a lower median than `best` but was left out of
 * "Mejor" because it completes under 80 %. `null` when there is none (L15: the sentence says
 * "Mejor", not "Más rápido", and only mentions such a model).
 */
export function fasterExcluded(cells: readonly CellStats[], best: CellStats): CellStats | null {
  const faster = cells
    .filter((c) => c.model !== best.model && c.n >= MIN_SAMPLES && !eligible(c) && c.median !== null && c.median < best.median!)
    .sort((a, b) => a.median! - b.median! || compareText(a.model, b.model));
  return faster[0] ?? null;
}

export type BestSentence =
  | {
      kind: 'best';
      model: string;
      /** `"13.6 s"`. */
      median: string;
      n: number;
      excluded: { model: string; text: string } | null;
      /** Plain text of the whole sentence (accessible names, announcements). */
      text: string;
    }
  | { kind: 'none'; text: string };

/**
 * The answer of a stage as one short sentence: `Mejor: <modelo> · <mediana> · n=<n>`, plus a gray
 * clause when a faster model was excluded by the 80 % rule; or why there is no winner.
 */
export function bestSentence(best: BestResult, cells: readonly CellStats[]): BestSentence {
  if (best.kind === 'none') {
    const text =
      best.reason === 'insufficient'
        ? 'Sin ganador: pocas ejecuciones (n<3)'
        : best.reason === 'low-completion'
          ? 'Sin ganador: ninguno llega a 80 % completadas'
          : 'Sin datos';
    return { kind: 'none', text };
  }
  const median = formatDuration(best.cell.median);
  const faster = fasterExcluded(cells, best.cell);
  const excluded = faster ? { model: faster.model, text: `${faster.model} es más rápido, pero completa <80 %` } : null;
  const base = `Mejor: ${best.model} · ${median} · n=${best.cell.n}`;
  return { kind: 'best', model: best.model, median, n: best.cell.n, excluded, text: excluded ? `${base} · ${excluded.text}` : base };
}

/** Seconds with one decimal and no unit (`13640` → `"13.6"`), for tables whose header carries the unit. */
export function formatSecondsPlain(ms: number | null): string {
  return ms === null ? '—' : (ms / 1000).toFixed(1);
}

/** `"10.5–14.2"` (seconds, one decimal); `"—"` when either end is missing. */
export function formatSecondsRange(from: number | null, to: number | null): string {
  return from === null || to === null ? '—' : `${formatSecondsPlain(from)}–${formatSecondsPlain(to)}`;
}

/** Minimum COMPLETED steps a model needs in a stage for its trend to be drawn (S12). */
export const MIN_TREND_SAMPLES = 4;
/** `title` of the change shown next to the trend line. */
export const TREND_TITLE = 'Cambio: mediana reciente menos mediana anterior';
/** `title` of the change when there are too few completed steps. */
export const TREND_MIN_TITLE = `Hacen falta al menos ${MIN_TREND_SAMPLES} pasos completados`;

/** Every step of the cell `stageId` × `model` (any status), oldest first (ties by run id). */
export function cellSeries(obs: readonly Observation[], stageId: string, model: string): Observation[] {
  return obs
    .filter((o) => o.stepId === stageId && o.model === model)
    .sort((a, b) => a.createdAt - b.createdAt || compareText(a.runId, b.runId));
}

/**
 * Change of a model's duration in a stage over time, in ms (artboard 02, `compute().delta`). Take the
 * COMPLETED steps in time order (`n` of them); with `n >= MIN_TREND_SAMPLES` (4), `h = floor(n / 2)`
 * and the change is `median(durations[h..]) - median(durations[..h])`: the median of the recent half
 * minus the median of the earlier half (the recent half takes the odd one out). Positive = slower,
 * negative = faster. `null` with fewer completed steps: a trend is never invented from a tiny sample.
 */
export function trendDelta(series: readonly Observation[]): number | null {
  const done = [...series]
    .filter((o) => o.status === 'COMPLETED')
    .sort((a, b) => a.createdAt - b.createdAt || compareText(a.runId, b.runId))
    .map((o) => o.durationMs);
  if (done.length < MIN_TREND_SAMPLES) {
    return null;
  }
  const half = Math.floor(done.length / 2);
  const sortedMedian = (values: number[]) => quantile(values.sort((a, b) => a - b), 0.5)!;
  return sortedMedian(done.slice(half)) - sortedMedian(done.slice(0, half));
}

/** The change in seconds with its sign (`+1.2 s`, `−8.0 s`, `0.0 s`); `—` when there is none. */
export function formatDelta(ms: number | null): string {
  if (ms === null) {
    return '—';
  }
  const text = (Math.abs(ms) / 1000).toFixed(1);
  return text === '0.0' ? '0.0 s' : `${ms > 0 ? '+' : '−'}${text} s`;
}

/**
 * Time axis of the trend lines: from the period start (or one day before the first observation for
 * "all") up to `now`, like the artboard. `null` without observations.
 */
export function trendDomain(obs: readonly Observation[], period: Period, now: number): TimeDomain | null {
  if (obs.length === 0) {
    return null;
  }
  const fromMs = period === 'all' ? Math.min(...obs.map((o) => o.createdAt)) - DAY_MS : now - PERIOD_DAYS[period] * DAY_MS;
  return now > fromMs ? { fromMs, toMs: now } : { fromMs, toMs: fromMs + DAY_MS };
}

/** The cells of a stage in race order: eligible by median, then n ≥ 3 by median, then the rest by observed count. */
export function raceOrder(cells: readonly CellStats[]): CellStats[] {
  const group = (c: CellStats) => (eligible(c) ? 0 : c.n >= MIN_SAMPLES ? 1 : 2);
  return [...cells].sort(
    (a, b) =>
      group(a) - group(b) ||
      (group(a) < 2 ? a.median! - b.median! : b.observed - a.observed) ||
      compareText(a.model, b.model),
  );
}

/** Under 80 % of the observed steps completed (and something observed): drawn red with ✕. */
export function lowCompletion(cell: CellStats): boolean {
  return cell.observed > 0 && cell.completed * 5 < cell.observed * 4;
}

/** Ticks of a duration axis; only the last one carries the unit ("0  5  10 … 25 s"). */
export function axisTicks(domain: ScaleDomain): DurationTick[] {
  const ticks = durationTicks(domain);
  return ticks.map((t, i) => (i === ticks.length - 1 ? t : { ...t, label: t.label.replace(/ (s|ms)$/, '') }));
}

const STACK_LEVELS = [0, -6, 6, -12];

/**
 * Vertical offsets (px) that keep the points of one row apart: scanning by position, each point takes
 * the first of the levels 0, −6, +6, −12 not used by a point closer than `minGap` px, else 0. The
 * result follows the order of `xs`; it never uses randomness.
 */
export function stackLevels(xs: readonly number[], minGap = 11): number[] {
  const placed: { x: number; level: number }[] = [];
  const levels = new Array<number>(xs.length).fill(0);
  xs
    .map((x, i) => ({ x, i }))
    .sort((a, b) => a.x - b.x || a.i - b.i)
    .forEach(({ x, i }) => {
      const level = STACK_LEVELS.find((l) => !placed.some((p) => p.level === l && Math.abs(p.x - x) < minGap)) ?? 0;
      levels[i] = level;
      placed.push({ x, level });
    });
  return levels;
}

export interface TooltipPlacement {
  x: number;
  y: number;
  placement: 'above' | 'below';
}

/**
 * Position of the tooltip (fixed, viewport px): centred above the mark, flipped below when it would
 * leave the top edge, and always clamped inside the viewport with an 8 px margin.
 */
export function placeTooltip(
  anchor: { left: number; top: number; right: number; bottom: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  gap = 6,
  margin = 8,
): TooltipPlacement {
  const above = anchor.top - size.height - gap;
  const placement = above < margin ? 'below' : 'above';
  const y = placement === 'above' ? above : anchor.bottom + gap;
  const centre = (anchor.left + anchor.right) / 2;
  const x = Math.max(margin, Math.min(centre - size.width / 2, viewport.width - size.width - margin));
  return { x, y: Math.max(margin, Math.min(y, viewport.height - size.height - margin)), placement };
}

export type ObservatoryEmpty = 'no-runs' | 'no-period-data' | 'ok';

export interface ObservatoryModel {
  model: string;
  /** Stable index by sorted model name over the pipeline's whole history (page uses `% MODEL_SLOTS`). */
  index: number;
  /** Observations of the model inside the period. */
  count: number;
}

export interface ObservatoryRow {
  stage: Stage;
  /** Aligned with `Observatory.models`. */
  cells: CellStats[];
  best: BestResult;
}

export interface Observatory {
  empty: ObservatoryEmpty;
  stages: Stage[];
  models: ObservatoryModel[];
  rows: ObservatoryRow[];
  /** Observations of the pipeline inside the period (what the chart draws). */
  observations: Observation[];
  time: TimeDomain | null;
  duration: ScaleDomain | null;
  bitacora: Observation[];
  counts: { observations: number; runs: number };
  /** Newest observation of the pipeline in the whole history (period ignored), epoch ms. */
  lastObservationAt: number | null;
}

/** Everything the page needs, from the raw `GET /api/runs` payload. `now` is injected. */
export function buildObservatory(
  runs: readonly RunSummaryDto[],
  options: { pipelineId: string; period: Period; now: number; bitacoraLimit?: number },
): Observatory {
  const { pipelineId, period, now } = options;
  const history = filterObservations(toObservations(runs), { pipelineId, period: 'all', now });
  const observations = filterObservations(history, { pipelineId, period, now });
  const empty: ObservatoryEmpty = history.length === 0 ? 'no-runs' : observations.length === 0 ? 'no-period-data' : 'ok';

  const allModels = modelList(history);
  const counts = new Map<string, number>();
  observations.forEach((o) => counts.set(o.model, (counts.get(o.model) ?? 0) + 1));
  const models = modelList(observations).map((model) => ({
    model,
    index: modelIndex(model, allModels),
    count: counts.get(model) ?? 0,
  }));

  const stages = stageList(observations);
  const rows = stages.map((stage) => {
    const cells = models.map((m) => cellStats(observations, stage.stepId, m.model));
    return { stage, cells, best: pickBest(cells) };
  });

  const range: TimeDomain | undefined =
    period === 'all' ? undefined : { fromMs: now - PERIOD_DAYS[period] * DAY_MS, toMs: now };
  return {
    empty,
    stages,
    models,
    rows,
    observations,
    time: observations.length === 0 ? null : timeDomain(observations, range),
    duration: durationDomain(observations),
    bitacora: bitacora(observations, options.bitacoraLimit ?? DEFAULT_BITACORA_LIMIT),
    counts: { observations: observations.length, runs: new Set(observations.map((o) => o.runId)).size },
    lastObservationAt: lastObservationAt(history),
  };
}

/** Locale-independent text order, so ties and indices are the same on every machine. */
function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
