import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import {
  AgentDto,
  ExecutionStatus,
  PipelineDto,
  PipelineResultDto,
  RunDetailDto,
  RunSummaryDto,
  SseMessage,
  StepResultDto,
  StepViewState,
  WorkbenchMode,
} from '../models/api.models';
import { ApiService } from '../services/api.service';
import { SseStreamService } from '../services/sse-stream.service';
import { CLOCK } from '../utils/clock';
import { formatSeconds } from '../utils/formatters';
import { targetName } from '../utils/target-name';

import { CODE_PRESETS, PromptPreset, presetsFor, targetKey } from '../utils/presets';

export type { PromptPreset } from '../utils/presets';

/** Examples of the code pipeline (kept for compatibility; per-target presets live in `utils/presets`). */
export const PROMPT_PRESETS: readonly PromptPreset[] = CODE_PRESETS;

const CATALOG_ERROR =
  'No se pudo conectar con la API en /api. Verificá que el backend Spring Boot esté corriendo en el puerto 8080.';

/**
 * Single source of truth for the workbench: catalog, editor, run streaming and history.
 * Provided by the root `App` component so every view component shares one instance, and the
 * workbench state (prompt, mode, target, model, a run in progress) survives route changes.
 *
 * State is private and writable only here; views read it through the public read-only
 * signals below and change it through the explicit methods (`setPrompt`, `setModel`,
 * `setMode`, `onTargetChange`, `execute`, `reloadCatalog`, ...). When the host component is
 * destroyed, an in-flight stream is aborted and no further state is written.
 */
@Injectable()
export class WorkbenchStore {
  private readonly api = inject(ApiService);
  private readonly sse = inject(SseStreamService);
  private readonly clock = inject(CLOCK);

  readonly #mode = signal<WorkbenchMode>('pipeline');
  readonly #agents = signal<AgentDto[]>([]);
  readonly #pipelines = signal<PipelineDto[]>([]);
  readonly #models = signal<string[]>([]);
  readonly #defaultModel = signal<string>('');
  readonly #selectedModel = signal<string>('');
  readonly #selectedPipelineId = signal<string>('');
  readonly #selectedAgentId = signal<string>('');

  readonly #promptInput = signal<string>('');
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
  readonly #announcement = signal<string>('');
  readonly #copiedStepId = signal<string | null>(null);
  readonly #runningStepStartedAt = signal<number | null>(null);

  readonly #runs = signal<RunSummaryDto[]>([]);
  readonly #loadingHistory = signal<boolean>(false);
  readonly #historyLoaded = signal<boolean>(false);
  readonly #historyError = signal<boolean>(false);
  readonly #viewingHistoryRun = signal<RunDetailDto | null>(null);

  readonly #documentTitle = signal<string>(workbenchTitle('pipeline'));
  readonly #savedNotice = signal<boolean>(false);

  readonly #catalogError = signal<string | null>(null);
  readonly #loadingCatalog = signal<boolean>(false);

  readonly mode = this.#mode.asReadonly();
  readonly agents = this.#agents.asReadonly();
  readonly pipelines = this.#pipelines.asReadonly();
  readonly models = this.#models.asReadonly();
  readonly defaultModel = this.#defaultModel.asReadonly();
  readonly selectedModel = this.#selectedModel.asReadonly();
  readonly selectedPipelineId = this.#selectedPipelineId.asReadonly();
  readonly selectedAgentId = this.#selectedAgentId.asReadonly();

  readonly promptInput = this.#promptInput.asReadonly();
  readonly isRunning = this.#isRunning.asReadonly();
  readonly steps = this.#steps.asReadonly();
  readonly activeStepIndex = this.#activeStepIndex.asReadonly();
  readonly showAllSteps = this.#showAllSteps.asReadonly();
  readonly activeRunId = this.#activeRunId.asReadonly();
  readonly totalDurationMs = this.#totalDurationMs.asReadonly();
  readonly runStatus = this.#runStatus.asReadonly();
  readonly announcement = this.#announcement.asReadonly();
  readonly copiedStepId = this.#copiedStepId.asReadonly();
  /** Clock time (`CLOCK`) at which the latest `step_started` arrived; `null` outside a live run. */
  readonly runningStepStartedAt = this.#runningStepStartedAt.asReadonly();

  readonly runs = this.#runs.asReadonly();
  readonly loadingHistory = this.#loadingHistory.asReadonly();
  /** `true` once a history load has succeeded at least once. */
  readonly historyLoaded = this.#historyLoaded.asReadonly();
  /** `true` when the latest history load failed (the last loaded list, if any, is kept). */
  readonly historyError = this.#historyError.asReadonly();
  readonly viewingHistoryRun = this.#viewingHistoryRun.asReadonly();
  /** Document title of the workbench route (`WorkbenchPage` applies it while it is shown). */
  readonly documentTitle = this.#documentTitle.asReadonly();
  /** `true` after a run was saved and the history refreshed, until dismissed or a new run starts. */
  readonly savedNotice = this.#savedNotice.asReadonly();

  /** Run/action error, falling back to the catalog load error while the catalog is unavailable. */
  readonly errorMessage = computed(() => this.#errorMessage() ?? this.#catalogError());
  readonly catalogFailed = computed(() => this.#catalogError() !== null);
  readonly loadingCatalog = this.#loadingCatalog.asReadonly();

  private abortController: AbortController | null = null;
  #destroyed = false;
  readonly #timers = new Set<ReturnType<typeof setTimeout>>();
  /** Pending live-region update; a newer announcement replaces it (one message per burst). */
  #announceTimer: ReturnType<typeof setTimeout> | null = null;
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

  readonly selectedPipeline = computed(
    () => this.pipelines().find((p) => p.id === this.selectedPipelineId()) ?? null,
  );

  /**
   * The output panel shows only when there is something to show: a run in progress or with output,
   * a saved run, or a stage the user selected. Otherwise the instrument takes the whole column.
   */
  readonly outputVisible = computed(
    () =>
      this.isRunning() ||
      this.viewingHistoryRun() !== null ||
      this.#stepSelected() ||
      this.runStatus() !== null ||
      this.steps().some((s) => s.status !== 'PENDING' || !!s.output),
  );

  /**
   * The name a saved run is shown under: the current catalog name of its pipeline or agent, falling
   * back to the stored name when the id is not in the catalog. Reactive: reads the catalog signals.
   */
  runName(run: { pipelineId: string; pipelineName: string }): string {
    return targetName(run, this.pipelines(), this.agents());
  }

  readonly selectedAgent = computed(
    () => this.agents().find((a) => a.id === this.selectedAgentId()) ?? null,
  );

  /** Composer copy (placeholder and examples) of the selected pipeline or agent. */
  readonly #targetPresets = computed(() =>
    presetsFor(
      targetKey(
        this.mode(),
        this.mode() === 'pipeline' ? this.selectedPipelineId() : this.selectedAgentId(),
      ),
    ),
  );
  /** Quick examples of the selected target; empty when it has none. */
  readonly presets = computed(() => this.#targetPresets().presets);
  /** Prompt placeholder of the selected target. */
  readonly promptPlaceholder = computed(() => this.#targetPresets().placeholder);

  readonly completedStepsCount = computed(
    () => this.steps().filter((s) => s.status === 'COMPLETED').length,
  );

  readonly visibleSteps = computed(() => {
    const all = this.steps();
    if (this.showAllSteps() || all.length <= 1) {
      return all.map((step, index) => ({ step, index }));
    }
    const idx = Math.min(this.activeStepIndex(), Math.max(0, all.length - 1));
    return all[idx] ? [{ step: all[idx], index: idx }] : [];
  });

  readonly inputLabel = computed(() => {
    if (this.mode() === 'pipeline') {
      return 'Especificación para el pipeline';
    }
    return this.selectedAgent()?.inputLabel ?? 'Entrada para el agente';
  });

  readonly canSubmit = computed(
    () =>
      !this.isRunning() &&
      this.promptInput().trim().length > 0 &&
      (this.mode() === 'pipeline' ? !!this.selectedPipelineId() : !!this.selectedAgentId()),
  );

  init(): void {
    this.updateDocumentTitle();
    void this.loadInitialData();
  }

  async loadInitialData(): Promise<void> {
    await this.loadCatalog();
    if (this.#destroyed) {
      return;
    }
    await this.refreshHistory();
  }

  /**
   * Retries loading agents, pipelines and models; the catalog alert clears on success.
   * A successful retry also refreshes the history, which likely failed alongside the catalog.
   */
  async reloadCatalog(): Promise<void> {
    if (this.#loadingCatalog()) {
      return;
    }
    const loaded = await this.loadCatalog();
    if (loaded && !this.#destroyed) {
      await this.refreshHistory();
    }
  }

  setPrompt(value: string): void {
    this.#promptInput.set(value);
  }

  setModel(model: string): void {
    this.#selectedModel.set(model);
  }

  /** Loads the catalog; resolves `true` only when it was applied (not failed, not destroyed). */
  private async loadCatalog(): Promise<boolean> {
    this.#loadingCatalog.set(true);
    try {
      const [pipelines, agents, modelsResp] = await Promise.all([
        firstValueFrom(this.api.listPipelines()),
        firstValueFrom(this.api.listAgents()),
        firstValueFrom(this.api.listModels()),
      ]);
      if (this.#destroyed) {
        return false;
      }

      this.#catalogError.set(null);
      this.#pipelines.set(pipelines);
      this.#agents.set(agents);
      this.#defaultModel.set(modelsResp.defaultModel);

      const availableModels =
        modelsResp.models.length > 0
          ? modelsResp.models
          : modelsResp.defaultModel
            ? [modelsResp.defaultModel]
            : [];
      this.#models.set(availableModels);
      this.#selectedModel.set(modelsResp.defaultModel || availableModels[0] || '');

      if (pipelines.length > 0 && !this.selectedPipelineId()) {
        this.#selectedPipelineId.set(pipelines[0].id);
        this.resetStepsFromSelection();
      }
      if (agents.length > 0 && !this.selectedAgentId()) {
        this.#selectedAgentId.set(agents[0].id);
      }
      return true;
    } catch {
      if (!this.#destroyed) {
        this.#catalogError.set(CATALOG_ERROR);
      }
      return false;
    } finally {
      if (!this.#destroyed) {
        this.#loadingCatalog.set(false);
      }
    }
  }

  async refreshHistory(): Promise<void> {
    this.#loadingHistory.set(true);
    try {
      const history = await firstValueFrom(this.api.listRuns());
      if (!this.#destroyed) {
        this.#runs.set(history);
        this.#historyLoaded.set(true);
        this.#historyError.set(false);
      }
    } catch {
      // Keeps the last loaded list instead of replacing it with an empty one; the history panel
      // shows the failure (an error state with retry, or a note above the kept list).
      if (!this.#destroyed) {
        this.#historyError.set(true);
      }
    } finally {
      if (!this.#destroyed) {
        this.#loadingHistory.set(false);
      }
    }
  }

  setMode(nextMode: WorkbenchMode): void {
    if (this.isRunning() || this.mode() === nextMode) {
      return;
    }
    this.#mode.set(nextMode);
    this.#viewingHistoryRun.set(null);
    this.#activeRunId.set(null);
    this.resetStepsFromSelection();
    this.updateDocumentTitle();
  }

  onTargetChange(id: string): void {
    if (this.mode() === 'pipeline') {
      this.#selectedPipelineId.set(id);
    } else {
      this.#selectedAgentId.set(id);
    }
    this.#viewingHistoryRun.set(null);
    this.#activeRunId.set(null);
    this.resetStepsFromSelection();
  }

  applyPreset(preset: PromptPreset): void {
    if (this.isRunning()) {
      return;
    }
    this.#viewingHistoryRun.set(null);
    this.#activeRunId.set(null);
    this.#promptInput.set(preset.prompt);
    this.announce(`Ejemplo cargado: ${preset.label}.`);
  }

  startNewRun(): void {
    if (this.isRunning()) {
      return;
    }
    this.#viewingHistoryRun.set(null);
    this.#activeRunId.set(null);
    this.#promptInput.set('');
    this.#errorMessage.set(null);
    this.#savedNotice.set(false);
    this.resetStepsFromSelection();
    this.updateDocumentTitle();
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

  async execute(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }

    const input = this.promptInput().trim();
    const model = this.selectedModel() || null;
    const url =
      this.mode() === 'pipeline'
        ? `/api/pipelines/${encodeURIComponent(this.selectedPipelineId())}/stream`
        : `/api/agents/${encodeURIComponent(this.selectedAgentId())}/stream`;

    this.#viewingHistoryRun.set(null);
    this.#errorMessage.set(null);
    this.#activeRunId.set(null);
    this.#totalDurationMs.set(null);
    this.#runStatus.set(null);
    this.#savedNotice.set(false);
    this.#completionAnnouncement = null;
    this.#savedDuringRun = false;
    this.resetStepsFromSelection();
    this.#activeStepIndex.set(0);
    this.#isRunning.set(true);
    this.announce('Ejecución iniciada.');

    const controller = new AbortController();
    this.abortController = controller;

    try {
      await this.sse.stream(
        url,
        { input, model },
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
        this.announce('Ejecución cancelada.');
      } else {
        const message = err instanceof Error ? err.message : 'Error durante el streaming SSE.';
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
    await this.refreshHistory();
    if (this.#savedDuringRun && !this.#destroyed && !this.isRunning()) {
      this.#savedNotice.set(true);
    }
  }

  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  /** Loads a saved run into the workbench; resolves `true` when it was loaded. */
  async openHistoryRun(runId: string): Promise<boolean> {
    if (this.isRunning()) {
      return false;
    }
    this.#errorMessage.set(null);
    try {
      const detail = await firstValueFrom(this.api.getRun(runId));
      if (this.#destroyed) {
        return false;
      }
      this.#viewingHistoryRun.set(detail);
      this.#savedNotice.set(false);
      this.#activeRunId.set(detail.id);
      this.#promptInput.set(detail.originalInput);
      this.#totalDurationMs.set(detail.totalDurationMs);
      this.#runStatus.set(detail.status);
      this.#activeStepIndex.set(0);
      this.#steps.set(
        detail.steps.map((s) => ({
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
      const name = this.runName(detail);
      this.#documentTitle.set(`${name} — Historial | Orkestra`);
      this.announce(`Corrida cargada: ${name}.`);
      return true;
    } catch {
      if (!this.#destroyed) {
        this.#errorMessage.set('No se pudo cargar el detalle de la ejecución seleccionada.');
      }
      return false;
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
      this.announce(`Salida de ${step.displayName} copiada al portapapeles.`);
      this.schedule(() => {
        if (this.copiedStepId() === step.stepId) {
          this.#copiedStepId.set(null);
        }
      }, 2000);
    } catch {
      if (!this.#destroyed) {
        this.#errorMessage.set('El navegador bloqueó el acceso al portapapeles.');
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
        this.announce(`Iniciando paso ${index + 1}: ${displayName}.`);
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
          this.#errorMessage.set(`Falló "${result.displayName}": ${result.errorMessage}`);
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
          this.#completionAnnouncement = `Ejecución completada en ${formatSeconds(result.totalDurationMs)}.`;
          this.announce(this.#completionAnnouncement);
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
          this.announce(
            this.#completionAnnouncement
              ? `${this.#completionAnnouncement} Guardada en el historial.`
              : 'Ejecución guardada en el historial.',
          );
        }
        break;
      }
    }
  }

  private resetStepsFromSelection(): void {
    this.#runningStepStartedAt.set(null);
    this.#totalDurationMs.set(null);
    this.#runStatus.set(null);
    this.#activeStepIndex.set(0);
    this.#stepSelected.set(false);
    if (this.mode() === 'pipeline') {
      const pipeline = this.selectedPipeline();
      this.#steps.set(
        (pipeline?.steps ?? []).map((s) => ({
          stepId: s.stepId,
          agentId: s.agentId,
          displayName: s.displayName,
          model: this.selectedModel(),
          output: '',
          durationMs: null,
          status: 'PENDING',
          errorMessage: null,
        })),
      );
    } else {
      const agent = this.selectedAgent();
      this.#steps.set(
        agent
          ? [
              {
                stepId: agent.id,
                agentId: agent.id,
                displayName: agent.displayName,
                model: this.selectedModel(),
                output: '',
                durationMs: null,
                status: 'PENDING',
                errorMessage: null,
              },
            ]
          : [],
      );
    }
  }

  private markRunningStepsCancelled(): void {
    this.#steps.update((list) =>
      list.map((step) =>
        step.status === 'RUNNING' ? { ...step, status: 'CANCELLED' } : step,
      ),
    );
  }

  private updateDocumentTitle(): void {
    this.#documentTitle.set(workbenchTitle(this.mode()));
  }

  private announce(message: string): void {
    this.#announcement.set('');
    if (this.#announceTimer !== null) {
      clearTimeout(this.#announceTimer);
      this.#timers.delete(this.#announceTimer);
    }
    this.#announceTimer = this.schedule(() => {
      this.#announceTimer = null;
      this.#announcement.set(message);
    }, 40);
  }

  /** setTimeout that is cancelled when the workbench is destroyed. */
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

function workbenchTitle(mode: WorkbenchMode): string {
  return `${mode === 'pipeline' ? 'Pipelines Multi-Agente' : 'Agente Individual'} | Orkestra`;
}
