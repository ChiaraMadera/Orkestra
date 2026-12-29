import { ExecutionStatus, StepLifecycle, StepViewState } from '../models/api.models';
import { formatSeconds } from './formatters';
import { StageLayout, StageMedian } from './latency';

/**
 * Pure display rules of the Workbench column (S10, T10a): the tone, glyph and word of a stage row,
 * which stages are open, the phase of the whole run and the text equivalent of a stage bar. The
 * time-scale math stays in `latency.ts`.
 */

/** Visual state of a stage row. `skip` is a stage that never ran because the run ended first. */
export type StageTone = 'run' | 'ok' | 'err' | 'cancel' | 'pend' | 'skip';

export const STAGE_GLYPH: Readonly<Record<StageTone, string>> = {
  run: '●',
  ok: '✓',
  err: '✕',
  cancel: '■',
  pend: '○',
  skip: '□',
};

export const STAGE_WORD: Readonly<Record<StageTone, string>> = {
  run: 'ejecutando',
  ok: 'completada',
  err: 'error',
  cancel: 'cancelada',
  pend: 'en espera',
  skip: 'no se ejecutó',
};

/** Tone of a stage; a pending stage waits only while the run can still reach it (`projectPending`). */
export function stageTone(status: StepLifecycle, projectPending: boolean): StageTone {
  switch (status) {
    case 'RUNNING':
      return 'run';
    case 'COMPLETED':
      return 'ok';
    case 'FAILED':
      return 'err';
    case 'CANCELLED':
      return 'cancel';
    case 'PENDING':
      return projectPending ? 'pend' : 'skip';
  }
}

/**
 * Whether a stage shows its full output. The user's choice (`override`) wins; otherwise the running,
 * failed and cancelled stages are open, completed ones fold to a preview, and the last stage of a
 * completed run stays open as its result.
 */
export function isStageOpen(
  tone: StageTone,
  override: boolean | undefined,
  isLast: boolean,
  runCompleted: boolean,
): boolean {
  if (override !== undefined) {
    return override;
  }
  if (tone === 'run' || tone === 'err' || tone === 'cancel') {
    return true;
  }
  return tone === 'ok' && isLast && runCompleted;
}

export type RunPhase = 'idle' | 'running' | 'completed' | 'failed' | 'cancelled' | 'incomplete';

/** Phase of the run: `incomplete` is a stream that closed after some stages without a final status. */
export function runPhase(
  isRunning: boolean,
  runStatus: ExecutionStatus | null,
  steps: readonly Pick<StepViewState, 'status'>[],
): RunPhase {
  if (isRunning) {
    return 'running';
  }
  switch (runStatus) {
    case 'COMPLETED':
      return 'completed';
    case 'FAILED':
      return 'failed';
    case 'CANCELLED':
      return 'cancelled';
    default:
      return steps.every((s) => s.status === 'PENDING') ? 'idle' : 'incomplete';
  }
}

/** Median of previous runs worded for hover and assistive technology. */
export function medianText(median: StageMedian): string {
  if (median.medianMs === null) {
    return 'sin mediana previa';
  }
  const runs = median.samples === 1 ? 'corrida anterior' : 'corridas anteriores';
  return `mediana ${formatSeconds(median.medianMs)} de ${median.samples} ${runs}`;
}

/** Text equivalent of a stage's bar (the bar itself is hidden from assistive technology). */
export function describeBar(
  status: StepLifecycle,
  layout: StageLayout,
  median: StageMedian,
  projectPending: boolean,
): string {
  let bar: string;
  if (layout.live) {
    bar = `Desde ${formatSeconds(layout.startMs)}, en curso hace ${formatSeconds(layout.barMs)}`;
  } else if (layout.barMs !== null) {
    bar = `De ${formatSeconds(layout.startMs)} a ${formatSeconds(layout.startMs + layout.barMs)}`;
  } else if (layout.ghostMs !== null) {
    bar = `Prevista desde ${formatSeconds(layout.startMs)} hasta ${formatSeconds(layout.startMs + layout.ghostMs)}`;
  } else if (status === 'CANCELLED') {
    bar = 'Cancelada sin duración registrada';
  } else if (projectPending) {
    bar = 'Sin duración';
  } else {
    bar = 'No ejecutada';
  }
  return `${bar}; ${medianText(median)}`;
}
