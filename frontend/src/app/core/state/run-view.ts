import { InjectionToken, Signal } from '@angular/core';
import { ExecutionStatus, RunSummaryDto, StepViewState } from '../models/api.models';

/** A stage with its position in the run. */
export interface IndexedStep {
  step: StepViewState;
  index: number;
}

/**
 * What the run views (waterfall, output panel, stage output) read and do. The workbench's live run
 * implements it with {@link WorkbenchStore} (provided by `App`); the run detail page provides a
 * page-local, read-only saved run (`SavedRunView`), so viewing a saved run never touches the workbench.
 */
export interface RunView {
  readonly steps: Signal<StepViewState[]>;
  readonly isRunning: Signal<boolean>;
  /** Clock time at which the running stage started; `null` outside a live run. */
  readonly runningStepStartedAt: Signal<number | null>;
  readonly runStatus: Signal<ExecutionStatus | null>;
  readonly activeStepIndex: Signal<number>;
  readonly showAllSteps: Signal<boolean>;
  readonly outputVisible: Signal<boolean>;
  readonly visibleSteps: Signal<IndexedStep[]>;
  readonly copiedStepId: Signal<string | null>;
  /** Model named while a stage is waiting for its first output. */
  readonly selectedModel: Signal<string>;
  /** Saved runs the medians are computed from. */
  readonly runs: Signal<RunSummaryDto[]>;
  /** Run target (`pipelineId`) the history is matched against. */
  readonly targetId: Signal<string>;
  /** Run excluded from the medians (the run being shown). */
  readonly activeRunId: Signal<string | null>;

  selectStep(index: number): void;
  toggleAllSteps(): void;
  copyOutput(step: StepViewState): Promise<void>;
}

export const RUN_VIEW = new InjectionToken<RunView>('RUN_VIEW');

/** The active stage only, or every stage when showing all (or when there is at most one). */
export function visibleStepsOf(steps: StepViewState[], showAll: boolean, activeIndex: number): IndexedStep[] {
  if (showAll || steps.length <= 1) {
    return steps.map((step, index) => ({ step, index }));
  }
  const idx = Math.min(activeIndex, Math.max(0, steps.length - 1));
  return steps[idx] ? [{ step: steps[idx], index: idx }] : [];
}
