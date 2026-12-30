import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import {
  ExecutionStatus,
  PipelineResultDto,
  SseMessage,
  StepResultDto,
  StepViewState,
} from '../models/api.models';
import { SseStreamService } from '../services/sse-stream.service';
import { CLOCK } from '../utils/clock';
import { formatSeconds } from '../utils/formatters';
import { AnnouncerStore } from './announcer.store';
import { HistoryStore } from './history.store';
import { visibleStepsOf } from './run-view';

/** What one run needs from the user's selection: the stream endpoint, its body and the pending stages. */
export interface RunRequest {
  url: string;
  body: { input: string; model: string | null };
  /** Stages of the selected target, all pending (see {@link RunStore.reset}). */
  steps: StepViewState[];
}

/**
 * The one live run of the workbench: its stages, progress, status, error and output interaction,
 * fed by the SSE stream. The user's selection lives in `WorkbenchStore`, which builds a
 * {@link RunRequest} and delegates to {@link execute}. State is private and writable only here;
 * views read the public read-only signals. When the store is destroyed, an in-flight stream is
 * aborted and no further state is written. Provided by the root `App` component.
 */
@Injectable()
export class RunStore {
  private readonly history = inject(HistoryStore);
  private readonly sse = inject(SseStreamService);
  private readonly clock = inject(CLOCK);
  private readonly announcer = inject(AnnouncerStore);

  readonly #isRunning = signal<boolean>(false);
  readonly #steps = signal<StepViewState[]>([]);
  readonly #activeStepIndex = signal<number>(0);
  readonly #showAllSteps = signal<boolean>(false);
  /** The user picked a stage in the waterfall since the steps were last reset. */
  readonly #stepSelected = signal<boolean>(false);
  readonly #activeRunId = signal<string | null>(null);
  readonly #totalDurationMs = signal<number | null>(null);
  readonly #runStatus = signal<ExecutionStatus | null>(null);
  readonly #errorMessage = signal<string | null>(null);
  readonly #copiedStepId = signal<string | null>(null);
  readonly #runningStepStartedAt = signal<number | null>(null);
  readonly #savedNotice = signal<boolean>(false);

  readonly isRunning = this.#isRunning.asReadonly();
  readonly steps = this.#steps.asReadonly();
  readonly activeStepIndex = this.#activeStepIndex.asReadonly();
  readonly showAllSteps = this.#showAllSteps.asReadonly();
  readonly activeRunId = this.#activeRunId.asReadonly();
  readonly totalDurationMs = this.#totalDurationMs.asReadonly();
  readonly runStatus = this.#runStatus.asReadonly();
  readonly copiedStepId = this.#copiedStepId.asReadonly();
  /** Clock time (`CLOCK`) at which the latest `step_started` arrived; `null` outside a live run. */
  readonly runningStepStartedAt = this.#runningStepStartedAt.asReadonly();
  /** `true` after a run was saved and the history refreshed, until dismissed or a new run starts. */
  readonly savedNotice = this.#savedNotice.asReadonly();
  /** Run/action error (a failed stage or run, a blocked clipboard); `null` when there is none. */
  readonly errorMessage = this.#errorMessage.asReadonly();

  /**
   * The output panel shows only when there is something to show: a run in progress or with output,
   * or a stage the user selected. Otherwise the instrument takes the whole column.
   */
  readonly outputVisible = computed(
    () =>
      this.isRunning() ||
      this.#stepSelected() ||
      this.runStatus() !== null ||
      this.steps().some((s) => s.status !== 'PENDING' || !!s.output),
  );

  readonly completedStepsCount = computed(
    () => this.steps().filter((s) => s.status === 'COMPLETED').length,
  );

  readonly visibleSteps = computed(() =>
    visibleStepsOf(this.steps(), this.showAllSteps(), this.activeStepIndex()),
  );

  private abortController: AbortController | null = null;
  #destroyed = false;
  readonly #timers = new Set<ReturnType<typeof setTimeout>>();
  /** Announcement of the current run's completion, repeated with the "saved" note on `run_saved`. */
  #completionAnnouncement: string | null = null;
  /** A `run_saved` event arrived during the current run. */
  #savedDuringRun = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
      this.abortController?.abort();
      this.abortController = null;
      this.#timers.forEach((timer) => clearTimeout(timer));
      this.#timers.clear();
    });
  }

  /**
   * Replaces the stages with the pending stages of the current selection and clears the progress
   * (timing, status, active and selected stage). The run id and the error are left as they are.
   */
  reset(steps: StepViewState[]): void {
    this.#runningStepStartedAt.set(null);
    this.#totalDurationMs.set(null);
    this.#runStatus.set(null);
    this.#activeStepIndex.set(0);
    this.#stepSelected.set(false);
    this.#steps.set(steps);
  }

  /** Forgets the saved run the stages were showing (the selection or the prompt changed). */
  clearActiveRun(): void {
    this.#activeRunId.set(null);
  }

  dismissSavedNotice(): void {
    this.#savedNotice.set(false);
  }

  selectStep(index: number): void {
    this.#activeStepIndex.set(index);
    this.#showAllSteps.set(false);
    this.#stepSelected.set(true);
  }

  toggleAllSteps(): void {
    this.#showAllSteps.update((current) => !current);
  }

  async execute(request: RunRequest): Promise<void> {
    this.#errorMessage.set(null);
    this.#activeRunId.set(null);
    this.#totalDurationMs.set(null);
    this.#runStatus.set(null);
    this.#savedNotice.set(false);
    this.#completionAnnouncement = null;
    this.#savedDuringRun = false;
    this.reset(request.steps);
    this.#activeStepIndex.set(0);
    this.#isRunning.set(true);
    this.announcer.announce('Run started.');

    const controller = new AbortController();
    this.abortController = controller;

    try {
      await this.sse.stream(
        request.url,
        request.body,
        (message) => this.handleSseMessage(message),
        controller.signal,
      );
    } catch (err) {
      if (this.#destroyed) {
        return;
      }
      if (controller.signal.aborted) {
        this.#runStatus.set('CANCELLED');
        this.markRunningStepsCancelled();
        this.announcer.announce('Run cancelled.');
      } else {
        const message = err instanceof Error ? err.message : 'Error during SSE streaming.';
        this.#errorMessage.set(message);
        this.#runStatus.set('FAILED');
      }
    } finally {
      if (this.abortController === controller) {
        this.abortController = null;
      }
    }
    if (this.#destroyed) {
      return;
    }
    this.#isRunning.set(false);
    await this.history.refreshHistory();
    if (this.#savedDuringRun && !this.#destroyed && !this.isRunning()) {
      this.#savedNotice.set(true);
    }
  }

  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async copyOutput(step: StepViewState): Promise<void> {
    if (!step.output) {
      return;
    }
    try {
      await navigator.clipboard.writeText(step.output);
      if (this.#destroyed) {
        return;
      }
      this.#copiedStepId.set(step.stepId);
      this.announcer.announce(`Output from ${step.displayName} copied to clipboard.`);
      this.schedule(() => {
        if (this.copiedStepId() === step.stepId) {
          this.#copiedStepId.set(null);
        }
      }, 2000);
    } catch {
      if (!this.#destroyed) {
        this.#errorMessage.set('The browser blocked clipboard access.');
      }
    }
  }

  private handleSseMessage(message: SseMessage): void {
    if (this.#destroyed) {
      return;
    }
    const data = message.data as Record<string, unknown>;
    switch (message.event) {
      case 'step_started': {
        const index = Number(data['stepIndex']);
        const model = String(data['model'] ?? '');
        const displayName = String(data['displayName'] ?? '');
        this.#activeStepIndex.set(index);
        this.#runningStepStartedAt.set(this.clock());
        this.#steps.update((list) =>
          list.map((step, i) =>
            i === index
              ? { ...step, status: 'RUNNING', model, output: '', errorMessage: null }
              : step,
          ),
        );
        this.announcer.announce(`Starting step ${index + 1}: ${displayName}.`);
        break;
      }
      case 'step_chunk': {
        const index = Number(data['stepIndex']);
        const chunk = String(data['chunk'] ?? '');
        this.#steps.update((list) =>
          list.map((step, i) => (i === index ? { ...step, output: step.output + chunk } : step)),
        );
        break;
      }
      case 'step_completed':
      case 'step_failed': {
        const index = Number(data['stepIndex']);
        const result = data['result'] as StepResultDto;
        this.#steps.update((list) =>
          list.map((step, i) =>
            i === index
              ? {
                  ...step,
                  output: result.output || step.output,
                  durationMs: result.durationMs,
                  status: result.status,
                  errorMessage: result.errorMessage,
                }
              : step,
          ),
        );
        if (result.status === 'FAILED' && result.errorMessage) {
          this.#errorMessage.set(`"${result.displayName}" failed: ${result.errorMessage}`);
        }
        break;
      }
      case 'pipeline_completed':
      case 'pipeline_failed':
      case 'pipeline_cancelled': {
        const result = data['result'] as PipelineResultDto;
        this.#totalDurationMs.set(result.totalDurationMs);
        this.#runStatus.set(result.status);
        if (result.status === 'COMPLETED') {
          this.#completionAnnouncement = `Run completed in ${formatSeconds(result.totalDurationMs)}.`;
          this.announcer.announce(this.#completionAnnouncement);
        } else if (result.errorMessage) {
          this.#errorMessage.set(result.errorMessage);
        }
        break;
      }
      case 'run_saved': {
        const runId = String(data['runId'] ?? '');
        if (runId) {
          this.#activeRunId.set(runId);
          this.#savedDuringRun = true;
          // One message for completion and save; the visual notice appears once the history is refreshed.
          this.announcer.announce(
            this.#completionAnnouncement
              ? `${this.#completionAnnouncement} Saved to history.`
              : 'Run saved to history.',
          );
        }
        break;
      }
    }
  }

  private markRunningStepsCancelled(): void {
    this.#steps.update((list) =>
      list.map((step) =>
        step.status === 'RUNNING' ? { ...step, status: 'CANCELLED' } : step,
      ),
    );
  }

  /** setTimeout that is cancelled when the store is destroyed. */
  private schedule(callback: () => void, ms: number): ReturnType<typeof setTimeout> {
    const timer = setTimeout(() => {
      this.#timers.delete(timer);
      if (!this.#destroyed) {
        callback();
      }
    }, ms);
    this.#timers.add(timer);
    return timer;
  }
}
