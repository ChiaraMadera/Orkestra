import { RunView } from './run-view';
import { RunStore } from './run.store';
import { WorkbenchStore } from './workbench.store';

/**
 * The {@link RunView} of the workbench's live run: the run itself comes from `RunStore`, the model
 * and the target it is shown against from the user's selection in `WorkbenchStore`.
 */
export function liveRunView(run: RunStore, selection: WorkbenchStore): RunView {
  return {
    steps: run.steps,
    isRunning: run.isRunning,
    runningStepStartedAt: run.runningStepStartedAt,
    runStatus: run.runStatus,
    activeStepIndex: run.activeStepIndex,
    showAllSteps: run.showAllSteps,
    outputVisible: run.outputVisible,
    visibleSteps: run.visibleSteps,
    copiedStepId: run.copiedStepId,
    selectedModel: selection.selectedModel,
    targetId: selection.targetId,
    activeRunId: run.activeRunId,
    selectStep: (index) => run.selectStep(index),
    toggleAllSteps: () => run.toggleAllSteps(),
    copyOutput: (step) => run.copyOutput(step),
  };
}
