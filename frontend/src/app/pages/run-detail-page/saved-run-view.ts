import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { RunDetailDto, StepViewState } from '../../core/models/api.models';
import { RunView, visibleStepsOf } from '../../core/state/run-view';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Page-local, read-only {@link RunView} of one saved run (route `/historial/:id`). It only reads the
 * workbench store (history for the medians, the shared announcer) and never writes its run state.
 */
@Injectable()
export class SavedRunView implements RunView {
  readonly #store = inject(WorkbenchStore);

  readonly #detail = signal<RunDetailDto | null>(null);
  readonly #activeStepIndex = signal(0);
  readonly #showAllSteps = signal(false);
  readonly #copiedStepId = signal<string | null>(null);
  #copyTimer: ReturnType<typeof setTimeout> | null = null;

  /** The saved run shown, or `null` while loading or when it could not be loaded. */
  readonly detail = this.#detail.asReadonly();

  readonly steps = computed<StepViewState[]>(() =>
    [...(this.#detail()?.steps ?? [])]
      .sort((a, b) => a.stepIndex - b.stepIndex)
      .map((s) => ({
        stepId: s.stepId,
        agentId: s.agentId,
        displayName: s.displayName,
        model: s.model,
        output: s.output,
        durationMs: s.durationMs,
        status: s.status,
        errorMessage: s.errorMessage,
      })),
  );
  readonly isRunning = signal(false).asReadonly();
  readonly runningStepStartedAt = signal<number | null>(null).asReadonly();
  readonly runStatus = computed(() => this.#detail()?.status ?? null);
  readonly activeStepIndex = this.#activeStepIndex.asReadonly();
  readonly showAllSteps = this.#showAllSteps.asReadonly();
  /** A saved run always shows its outputs. */
  readonly outputVisible = signal(true).asReadonly();
  readonly visibleSteps = computed(() =>
    visibleStepsOf(this.steps(), this.showAllSteps(), this.activeStepIndex()),
  );
  readonly copiedStepId = this.#copiedStepId.asReadonly();
  readonly selectedModel = computed(() => this.#detail()?.model ?? '');
  readonly runs = this.#store.runs;
  readonly targetId = computed(() => this.#detail()?.pipelineId ?? '');
  /** The run itself is excluded from its own medians. */
  readonly activeRunId = computed(() => this.#detail()?.id ?? null);

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.#copyTimer !== null) {
        clearTimeout(this.#copyTimer);
      }
    });
  }

  show(detail: RunDetailDto | null): void {
    this.#detail.set(detail);
    this.#activeStepIndex.set(0);
    this.#showAllSteps.set(false);
    this.#copiedStepId.set(null);
  }

  selectStep(index: number): void {
    this.#activeStepIndex.set(index);
    this.#showAllSteps.set(false);
  }

  toggleAllSteps(): void {
    this.#showAllSteps.update((current) => !current);
  }

  async copyOutput(step: StepViewState): Promise<void> {
    if (!step.output) {
      return;
    }
    try {
      await navigator.clipboard.writeText(step.output);
      this.#copiedStepId.set(step.stepId);
      this.#store.announce(`Salida de ${step.displayName} copiada al portapapeles.`);
      if (this.#copyTimer !== null) {
        clearTimeout(this.#copyTimer);
      }
      this.#copyTimer = setTimeout(() => {
        this.#copyTimer = null;
        if (this.#copiedStepId() === step.stepId) {
          this.#copiedStepId.set(null);
        }
      }, 2000);
    } catch {
      this.#store.announce('El navegador bloqueó el acceso al portapapeles.');
    }
  }
}
