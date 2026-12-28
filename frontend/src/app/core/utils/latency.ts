import { RunSummaryDto, StepLifecycle } from '../models/api.models';

/**
 * Pure latency math for the waterfall (design 03): medians of previous runs, the shared time
 * scale and the offset of each stage on it. Stages of a pipeline run one after another, so a
 * stage starts where the previous one ended (the scale is cumulative stage time).
 */

/** Median of the values (mean of the two middle ones for an even count); `null` when empty. */
export function median(values: readonly number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Run target id the backend stores for a single-agent run (`PipelineExecutionController`). */
export function agentTargetId(agentId: string): string {
  return `agent:${agentId}`;
}

export interface StageKey {
  stepId: string;
  agentId: string;
}

export interface StageMedian {
  /** Median duration in whole ms, or `null` when no previous run completed this stage. */
  medianMs: number | null;
  /** Number of previous COMPLETED executions of this stage the median is based on. */
  samples: number;
}

/**
 * Median duration of every stage over the previous runs of the same target (`pipelineId`), using
 * only COMPLETED steps matched by `stepId` and `agentId`. `excludeRunId` (the current run) is skipped.
 */
export function stageMedians(
  runs: readonly RunSummaryDto[],
  targetId: string,
  stages: readonly StageKey[],
  excludeRunId: string | null,
): StageMedian[] {
  const previous = runs.filter((run) => run.pipelineId === targetId && run.id !== excludeRunId);
  return stages.map((stage) => {
    const durations = previous.flatMap((run) =>
      (run.steps ?? [])
        .filter(
          (step) =>
            step.status === 'COMPLETED' && step.stepId === stage.stepId && step.agentId === stage.agentId,
        )
        .map((step) => step.durationMs),
    );
    const value = median(durations);
    return { medianMs: value === null ? null : Math.round(value), samples: durations.length };
  });
}

export interface ScaleDomain {
  maxMs: number;
  stepMs: number;
  ticks: number[];
}

/**
 * Time-scale domain from 0 to `maxEndMs` rounded up to a 1-2-5 step, with at most `maxIntervals`
 * intervals. `null` when there is nothing to scale (no measured or expected duration).
 */
export function scaleDomain(maxEndMs: number, maxIntervals = 8): ScaleDomain | null {
  if (!(maxEndMs > 0)) {
    return null;
  }
  const raw = maxEndMs / maxIntervals;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  let stepMs = 10 * magnitude;
  for (const factor of [1, 2, 5]) {
    if (factor * magnitude >= raw) {
      stepMs = factor * magnitude;
      break;
    }
  }
  stepMs = Math.max(1, stepMs);
  const intervals = Math.ceil(maxEndMs / stepMs);
  const ticks = Array.from({ length: intervals + 1 }, (_, i) => i * stepMs);
  return { maxMs: intervals * stepMs, stepMs, ticks };
}

/** Position of `ms` on the domain as a percentage, clamped to 0–100. */
export function percentOf(ms: number, domain: ScaleDomain): number {
  return Math.min(100, Math.max(0, (ms / domain.maxMs) * 100));
}

/** Axis label: seconds once the domain reaches one second, otherwise milliseconds. */
export function formatAxisTick(ms: number, domain: ScaleDomain): string {
  if (domain.maxMs >= 1000) {
    return `${Number((ms / 1000).toFixed(2))} s`;
  }
  return `${ms} ms`;
}

export interface StageInput {
  status: StepLifecycle;
  /** Measured duration; `null` while pending or running (and for a cancelled stage without one). */
  durationMs: number | null;
  medianMs: number | null;
}

export interface StageLayout {
  /** Offset on the shared scale: where the stage started, or is expected to start. */
  startMs: number;
  /** Measured duration, or the elapsed time of the running stage; `null` when there is no bar. */
  barMs: number | null;
  /** The bar belongs to the running stage and keeps growing. */
  live: boolean;
  /** Median ghost bar width, drawn from `startMs`; `null` when not drawn. */
  ghostMs: number | null;
  /** Rightmost point the row draws (bar or ghost). */
  endMs: number;
}

/**
 * Lays the stages out back to back. A measured stage occupies its duration; the running stage
 * occupies the larger of its elapsed time and its median. With `projectPending` (before or during a
 * run), pending stages are projected after it with their median ghost; once the run has ended, a
 * stage that never ran has neither bar nor ghost.
 */
export function layoutStages(
  stages: readonly StageInput[],
  options: { runningElapsedMs: number | null; projectPending: boolean },
): StageLayout[] {
  let cursor = 0;
  return stages.map((stage) => {
    const startMs = cursor;
    let barMs: number | null = null;
    let live = false;
    let ghostMs: number | null = null;

    if (stage.durationMs !== null) {
      barMs = stage.durationMs;
      ghostMs = stage.medianMs;
      cursor = startMs + stage.durationMs;
    } else if (stage.status === 'RUNNING') {
      barMs = options.runningElapsedMs ?? 0;
      live = true;
      ghostMs = stage.medianMs;
      cursor = startMs + Math.max(barMs, stage.medianMs ?? 0);
    } else if (stage.status === 'PENDING' && options.projectPending) {
      ghostMs = stage.medianMs;
      cursor = startMs + (stage.medianMs ?? 0);
    }

    const endMs = Math.max(startMs + (barMs ?? 0), ghostMs === null ? 0 : startMs + ghostMs);
    return { startMs, barMs, live, ghostMs, endMs };
  });
}
