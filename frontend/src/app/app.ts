import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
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
} from './core/models/api.models';
import { ApiService } from './core/services/api.service';
import { SseStreamService } from './core/services/sse-stream.service';
import { ThemeService } from './core/services/theme.service';

export interface PromptPreset {
  label: string;
  prompt: string;
}

@Component({
  selector: 'app-root',
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  private readonly api = inject(ApiService);
  private readonly sse = inject(SseStreamService);
  private readonly titleService = inject(Title);
  readonly theme = inject(ThemeService);

  readonly presets: readonly PromptPreset[] = [
    {
      label: 'Clase Money inmutable',
      prompt:
        'Crea un record Java Money(BigDecimal amount, Currency currency) inmutable con suma, resta y validación de misma moneda.',
    },
    {
      label: 'Validador de CUIT',
      prompt:
        'Implementa una clase Java CuitValidator que valide formato y dígito verificador de un CUIT argentino.',
    },
    {
      label: 'RateLimiter en memoria',
      prompt:
        'Implementa un RateLimiter thread-safe en Java usando ventana fija por clave con límite configurable por minuto.',
    },
  ];

  readonly mode = signal<WorkbenchMode>('pipeline');
  readonly agents = signal<AgentDto[]>([]);
  readonly pipelines = signal<PipelineDto[]>([]);
  readonly models = signal<string[]>([]);
  readonly defaultModel = signal<string>('');
  readonly selectedModel = signal<string>('');
  readonly selectedPipelineId = signal<string>('');
  readonly selectedAgentId = signal<string>('');

  readonly promptInput = signal<string>('');
  readonly isRunning = signal<boolean>(false);
  readonly steps = signal<StepViewState[]>([]);
  readonly activeStepIndex = signal<number>(0);
  readonly showAllSteps = signal<boolean>(false);
  readonly activeRunId = signal<string | null>(null);
  readonly totalDurationMs = signal<number | null>(null);
  readonly runStatus = signal<ExecutionStatus | null>(null);
  readonly errorMessage = signal<string | null>(null);
  readonly announcement = signal<string>('');
  readonly copiedStepId = signal<string | null>(null);

  readonly runs = signal<RunSummaryDto[]>([]);
  readonly loadingHistory = signal<boolean>(false);
  readonly viewingHistoryRun = signal<RunDetailDto | null>(null);

  private abortController: AbortController | null = null;

  readonly selectedPipeline = computed(
    () => this.pipelines().find((p) => p.id === this.selectedPipelineId()) ?? null,
  );

  readonly selectedAgent = computed(
    () => this.agents().find((a) => a.id === this.selectedAgentId()) ?? null,
  );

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

  ngOnInit(): void {
    this.updateDocumentTitle();
    void this.loadInitialData();
  }

  async loadInitialData(): Promise<void> {
    this.errorMessage.set(null);
    try {
      const [pipelines, agents, modelsResp] = await Promise.all([
        firstValueFrom(this.api.listPipelines()),
        firstValueFrom(this.api.listAgents()),
        firstValueFrom(this.api.listModels()),
      ]);

      this.pipelines.set(pipelines);
      this.agents.set(agents);
      this.defaultModel.set(modelsResp.defaultModel);

      const availableModels =
        modelsResp.models.length > 0
          ? modelsResp.models
          : modelsResp.defaultModel
            ? [modelsResp.defaultModel]
            : [];
      this.models.set(availableModels);
      this.selectedModel.set(modelsResp.defaultModel || availableModels[0] || '');

      if (pipelines.length > 0 && !this.selectedPipelineId()) {
        this.selectedPipelineId.set(pipelines[0].id);
        this.resetStepsFromSelection();
      }
      if (agents.length > 0 && !this.selectedAgentId()) {
        this.selectedAgentId.set(agents[0].id);
      }
    } catch {
      this.errorMessage.set(
        'No se pudo conectar con la API en /api. Verificá que el backend Spring Boot esté corriendo en el puerto 8080.',
      );
    }

    await this.refreshHistory();
  }

  async refreshHistory(): Promise<void> {
    this.loadingHistory.set(true);
    try {
      const history = await firstValueFrom(this.api.listRuns());
      this.runs.set(history);
    } catch {
      // El error de conectividad ya se informa en el banner principal si aplica.
    } finally {
      this.loadingHistory.set(false);
    }
  }

  setMode(nextMode: WorkbenchMode): void {
    if (this.isRunning() || this.mode() === nextMode) {
      return;
    }
    this.mode.set(nextMode);
    this.viewingHistoryRun.set(null);
    this.activeRunId.set(null);
    this.resetStepsFromSelection();
    this.updateDocumentTitle();
  }

  onTargetChange(id: string): void {
    if (this.mode() === 'pipeline') {
      this.selectedPipelineId.set(id);
    } else {
      this.selectedAgentId.set(id);
    }
    this.viewingHistoryRun.set(null);
    this.activeRunId.set(null);
    this.resetStepsFromSelection();
  }

  applyPreset(preset: PromptPreset): void {
    if (this.isRunning()) {
      return;
    }
    this.viewingHistoryRun.set(null);
    this.activeRunId.set(null);
    this.promptInput.set(preset.prompt);
    this.announce(`Ejemplo cargado: ${preset.label}.`);
  }

  startNewRun(): void {
    if (this.isRunning()) {
      return;
    }
    this.viewingHistoryRun.set(null);
    this.activeRunId.set(null);
    this.promptInput.set('');
    this.errorMessage.set(null);
    this.resetStepsFromSelection();
    this.updateDocumentTitle();
  }

  selectStep(index: number): void {
    this.activeStepIndex.set(index);
    this.showAllSteps.set(false);
  }

  toggleAllSteps(): void {
    this.showAllSteps.update((current) => !current);
  }

  onTextareaKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && this.canSubmit()) {
      event.preventDefault();
      void this.execute();
    }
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

    this.viewingHistoryRun.set(null);
    this.errorMessage.set(null);
    this.activeRunId.set(null);
    this.totalDurationMs.set(null);
    this.runStatus.set(null);
    this.resetStepsFromSelection();
    this.activeStepIndex.set(0);
    this.isRunning.set(true);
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
      if (controller.signal.aborted) {
        this.runStatus.set('CANCELLED');
        this.markRunningStepsCancelled();
        this.announce('Ejecución cancelada.');
      } else {
        const message = err instanceof Error ? err.message : 'Error durante el streaming SSE.';
        this.errorMessage.set(message);
        this.runStatus.set('FAILED');
      }
    } finally {
      this.isRunning.set(false);
      this.abortController = null;
      await this.refreshHistory();
    }
  }

  cancel(): void {
    if (this.abortController) {
      this.abortController.abort();
    }
  }

  async openHistoryRun(runId: string): Promise<void> {
    if (this.isRunning()) {
      return;
    }
    this.errorMessage.set(null);
    try {
      const detail = await firstValueFrom(this.api.getRun(runId));
      this.viewingHistoryRun.set(detail);
      this.activeRunId.set(detail.id);
      this.promptInput.set(detail.originalInput);
      this.totalDurationMs.set(detail.totalDurationMs);
      this.runStatus.set(detail.status);
      this.activeStepIndex.set(0);
      this.steps.set(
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
      this.titleService.setTitle(`${detail.pipelineName} — Historial | Orkestra`);
      this.announce(`Corrida cargada: ${detail.pipelineName}.`);
    } catch {
      this.errorMessage.set('No se pudo cargar el detalle de la ejecución seleccionada.');
    }
  }

  async copyOutput(step: StepViewState): Promise<void> {
    if (!step.output) {
      return;
    }
    try {
      await navigator.clipboard.writeText(step.output);
      this.copiedStepId.set(step.stepId);
      this.announce(`Salida de ${step.displayName} copiada al portapapeles.`);
      setTimeout(() => {
        if (this.copiedStepId() === step.stepId) {
          this.copiedStepId.set(null);
        }
      }, 2000);
    } catch {
      this.errorMessage.set('El navegador bloqueó el acceso al portapapeles.');
    }
  }

  formatDuration(ms: number | null): string {
    if (ms === null || ms === undefined) {
      return '—';
    }
    if (ms < 1000) {
      return `${ms} ms`;
    }
    return `${(ms / 1000).toFixed(2)} s`;
  }

  formatTimestamp(iso: string): string {
    try {
      return new Intl.DateTimeFormat('es-AR', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch {
      return '';
    }
  }

  lineCount(text: string): number {
    if (!text) {
      return 0;
    }
    return text.split('\n').length;
  }

  statusLabel(status: StepViewState['status'] | ExecutionStatus): string {
    switch (status) {
      case 'PENDING':
        return 'Pendiente';
      case 'RUNNING':
        return 'En curso';
      case 'COMPLETED':
        return 'Completado';
      case 'FAILED':
        return 'Error';
      case 'CANCELLED':
        return 'Cancelado';
    }
  }

  private handleSseMessage(message: SseMessage): void {
    const data = message.data as Record<string, unknown>;
    switch (message.event) {
      case 'step_started': {
        const index = Number(data['stepIndex']);
        const model = String(data['model'] ?? '');
        const displayName = String(data['displayName'] ?? '');
        this.activeStepIndex.set(index);
        this.steps.update((list) =>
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
        this.steps.update((list) =>
          list.map((step, i) => (i === index ? { ...step, output: step.output + chunk } : step)),
        );
        break;
      }
      case 'step_completed':
      case 'step_failed': {
        const index = Number(data['stepIndex']);
        const result = data['result'] as StepResultDto;
        this.steps.update((list) =>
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
          this.errorMessage.set(`Falló "${result.displayName}": ${result.errorMessage}`);
        }
        break;
      }
      case 'pipeline_completed':
      case 'pipeline_failed':
      case 'pipeline_cancelled': {
        const result = data['result'] as PipelineResultDto;
        this.totalDurationMs.set(result.totalDurationMs);
        this.runStatus.set(result.status);
        if (result.status === 'COMPLETED') {
          this.announce(
            `Ejecución completada en ${this.formatDuration(result.totalDurationMs)}.`,
          );
        } else if (result.errorMessage) {
          this.errorMessage.set(result.errorMessage);
        }
        break;
      }
      case 'run_saved': {
        const runId = String(data['runId'] ?? '');
        if (runId) {
          this.activeRunId.set(runId);
        }
        break;
      }
    }
  }

  private resetStepsFromSelection(): void {
    this.totalDurationMs.set(null);
    this.runStatus.set(null);
    this.activeStepIndex.set(0);
    if (this.mode() === 'pipeline') {
      const pipeline = this.selectedPipeline();
      this.steps.set(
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
      this.steps.set(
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
    this.steps.update((list) =>
      list.map((step) =>
        step.status === 'RUNNING' ? { ...step, status: 'CANCELLED' } : step,
      ),
    );
  }

  private updateDocumentTitle(): void {
    const view = this.mode() === 'pipeline' ? 'Pipelines Multi-Agente' : 'Agente Individual';
    this.titleService.setTitle(`${view} | Orkestra`);
  }

  private announce(message: string): void {
    this.announcement.set('');
    setTimeout(() => this.announcement.set(message), 40);
  }
}
