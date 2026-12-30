import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { StepViewState, WorkbenchMode } from '../models/api.models';
import { agentTargetId } from '../utils/latency';
import { targetName } from '../utils/target-name';
import { AnnouncerStore } from './announcer.store';
import { CatalogStore } from './catalog.store';
import { HistoryStore } from './history.store';
import { RunStore } from './run.store';

import { CODE_PRESETS, PromptPreset, presetsFor, targetKey } from '../utils/presets';

export type { PromptPreset } from '../utils/presets';

/** Examples of the code pipeline (kept for compatibility; per-target presets live in `utils/presets`). */
export const PROMPT_PRESETS: readonly PromptPreset[] = CODE_PRESETS;

/**
 * The user's selection and editor of the workbench: mode, target, model and prompt (the catalog,
 * the history and the live run live in `CatalogStore`, `HistoryStore` and `RunStore`; the
 * live-region announcements in `AnnouncerStore`).
 * Provided by the root `App` component so every view component shares one instance, and the
 * workbench state (prompt, mode, target, model) survives route changes.
 * Saved runs are viewed on their own page (`RunDetailPage`) and never loaded into this store.
 * {@link execute} builds the run request from the selection and delegates to `RunStore`.
 *
 * State is private and writable only here; views read it through the public read-only
 * signals below and change it through the explicit methods (`setPrompt`, `setModel`,
 * `setMode`, `onTargetChange`, `execute`, `reloadCatalog`, ...). Once the host component is
 * destroyed, no further state is written.
 */
@Injectable()
export class WorkbenchStore {
  private readonly catalog = inject(CatalogStore);
  private readonly history = inject(HistoryStore);
  private readonly run = inject(RunStore);
  private readonly announcer = inject(AnnouncerStore);

  readonly #mode = signal<WorkbenchMode>('pipeline');
  readonly #selectedModel = signal<string>('');
  readonly #selectedPipelineId = signal<string>('');
  readonly #selectedAgentId = signal<string>('');

  readonly #promptInput = signal<string>('');
  readonly #documentTitle = signal<string>(workbenchTitle());

  readonly mode = this.#mode.asReadonly();
  readonly selectedModel = this.#selectedModel.asReadonly();
  readonly selectedPipelineId = this.#selectedPipelineId.asReadonly();
  readonly selectedAgentId = this.#selectedAgentId.asReadonly();

  readonly promptInput = this.#promptInput.asReadonly();
  /** Document title of the workbench route (`WorkbenchPage` applies it while it is shown). */
  readonly documentTitle = this.#documentTitle.asReadonly();
  /** Run/action error, falling back to the catalog load error while the catalog is unavailable. */
  readonly errorMessage = computed(() => this.run.errorMessage() ?? this.catalog.catalogError());

  #destroyed = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
    });
  }

  readonly selectedPipeline = computed(
    () => this.catalog.pipelines().find((p) => p.id === this.selectedPipelineId()) ?? null,
  );

  /** Run target of the current selection, as the backend stores it (`agent:<id>` for an agent). */
  readonly targetId = computed(() =>
    this.mode() === 'pipeline' ? this.selectedPipelineId() : agentTargetId(this.selectedAgentId()),
  );

  /**
   * The name a saved run is shown under: the current catalog name of its pipeline or agent, falling
   * back to the stored name when the id is not in the catalog. Reactive: reads the catalog signals.
   */
  runName(run: { pipelineId: string; pipelineName: string }): string {
    return targetName(run, this.catalog.pipelines(), this.catalog.agents());
  }

  readonly selectedAgent = computed(
    () => this.catalog.agents().find((a) => a.id === this.selectedAgentId()) ?? null,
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

  readonly inputLabel = computed(() => {
    if (this.mode() === 'pipeline') {
      return 'Specification for the pipeline';
    }
    return this.selectedAgent()?.inputLabel ?? 'Input for the agent';
  });

  readonly canSubmit = computed(
    () =>
      !this.run.isRunning() &&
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
    await this.history.refreshHistory();
  }

  /**
   * Retries loading agents, pipelines and models; the catalog alert clears on success.
   * A successful retry also refreshes the history, which likely failed alongside the catalog.
   */
  async reloadCatalog(): Promise<void> {
    if (this.catalog.loadingCatalog()) {
      return;
    }
    const loaded = await this.loadCatalog();
    if (loaded && !this.#destroyed) {
      await this.history.refreshHistory();
    }
  }

  setPrompt(value: string): void {
    this.#promptInput.set(value);
  }

  setModel(model: string): void {
    this.#selectedModel.set(model);
  }

  /**
   * Loads the catalog and, once applied, picks the default selection: the default model and the
   * first pipeline and agent when none is selected. Resolves `true` only when it was applied.
   */
  private async loadCatalog(): Promise<boolean> {
    const loaded = await this.catalog.load();
    if (!loaded || this.#destroyed) {
      return false;
    }

    this.#selectedModel.set(this.catalog.defaultModel() || this.catalog.models()[0] || '');

    const pipelines = this.catalog.pipelines();
    const agents = this.catalog.agents();
    if (pipelines.length > 0 && !this.selectedPipelineId()) {
      this.#selectedPipelineId.set(pipelines[0].id);
      this.resetRunFromSelection();
    }
    if (agents.length > 0 && !this.selectedAgentId()) {
      this.#selectedAgentId.set(agents[0].id);
    }
    return true;
  }

  setMode(nextMode: WorkbenchMode): void {
    if (this.run.isRunning() || this.mode() === nextMode) {
      return;
    }
    this.#mode.set(nextMode);
    this.run.clearActiveRun();
    this.resetRunFromSelection();
    this.updateDocumentTitle();
  }

  onTargetChange(id: string): void {
    if (this.mode() === 'pipeline') {
      this.#selectedPipelineId.set(id);
    } else {
      this.#selectedAgentId.set(id);
    }
    this.run.clearActiveRun();
    this.resetRunFromSelection();
  }

  applyPreset(preset: PromptPreset): void {
    if (this.run.isRunning()) {
      return;
    }
    this.run.clearActiveRun();
    this.#promptInput.set(preset.prompt);
    this.announcer.announce(`Example loaded: ${preset.label}.`);
  }

  /**
   * "Use this specification": puts a saved run's prompt into the editor and selects its target
   * (mode and pipeline or agent, when still in the catalog). Never runs; ignored during a run.
   */
  useSpecification(run: { pipelineId: string; originalInput: string }): boolean {
    if (this.run.isRunning()) {
      return false;
    }
    const agentPrefix = agentTargetId('');
    const isAgent = run.pipelineId.startsWith(agentPrefix);
    const id = isAgent ? run.pipelineId.slice(agentPrefix.length) : run.pipelineId;
    this.setMode(isAgent ? 'agent' : 'pipeline');
    const known = isAgent
      ? this.catalog.agents().some((agent) => agent.id === id)
      : this.catalog.pipelines().some((pipeline) => pipeline.id === id);
    const current = isAgent ? this.selectedAgentId() : this.selectedPipelineId();
    if (known && id !== current) {
      this.onTargetChange(id);
    }
    this.#promptInput.set(run.originalInput);
    this.announcer.announce('Specification loaded into the workbench.');
    return true;
  }

  async execute(): Promise<void> {
    if (!this.canSubmit()) {
      return;
    }

    const url =
      this.mode() === 'pipeline'
        ? `/api/pipelines/${encodeURIComponent(this.selectedPipelineId())}/stream`
        : `/api/agents/${encodeURIComponent(this.selectedAgentId())}/stream`;

    await this.run.execute({
      url,
      body: { input: this.promptInput().trim(), model: this.selectedModel() || null },
      steps: this.pendingSteps(),
    });
  }

  /** Shows the pending stages of the current selection in the run. */
  private resetRunFromSelection(): void {
    this.run.reset(this.pendingSteps());
  }

  /** The stages of the selected pipeline (or the selected agent's single stage), all pending. */
  private pendingSteps(): StepViewState[] {
    if (this.mode() === 'pipeline') {
      const pipeline = this.selectedPipeline();
      return (pipeline?.steps ?? []).map((s) => ({
        stepId: s.stepId,
        agentId: s.agentId,
        displayName: s.displayName,
        model: this.selectedModel(),
        output: '',
        durationMs: null,
        status: 'PENDING',
        errorMessage: null,
      }));
    }
    const agent = this.selectedAgent();
    return agent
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
      : [];
  }

  private updateDocumentTitle(): void {
    this.#documentTitle.set(workbenchTitle());
  }
}

function workbenchTitle(): string {
  return 'Orkestra';
}
