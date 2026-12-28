import { Component, computed, effect, inject, signal } from '@angular/core';
import { StepViewState } from '../../core/models/api.models';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import { formatDuration, statusLabel } from '../../core/utils/formatters';
import {
  StageLayout,
  StageMedian,
  agentTargetId,
  formatAxisTick,
  layoutStages,
  percentOf,
  scaleDomain,
  stageMedians,
} from '../../core/utils/latency';

interface WaterfallRow {
  index: number;
  step: StepViewState;
  layout: StageLayout;
  median: StageMedian;
  /** Text equivalent of the row's bars for assistive technology. */
  barText: string;
  /** Median of previous runs, shown on hover/focus (`title` and the revealed `.wf-median`). */
  medianText: string;
  selected: boolean;
}

/** Live clock refresh while a stage is running. */
const TICK_MS = 250;

/**
 * Run instrument (design 03): latency waterfall with one selectable row per stage, bars on a
 * shared time scale, a live bar and "ahora" marker for the running stage, and median ghost bars
 * of previous runs of the same target. Rows show name, bar and duration; the status word only for
 * running, failed and cancelled stages, and the median value on hover/focus (S6). The math lives
 * in `core/utils/latency.ts`.
 */
@Component({
  selector: 'section[app-pipeline-stage]',
  templateUrl: './pipeline-stage.html',
  styleUrl: './pipeline-stage.css',
  host: { class: 'pipeline-stage', 'aria-labelledby': 'steps-heading' },
})
export class PipelineStage {
  readonly store = inject(WorkbenchStore);
  readonly #clock = inject(CLOCK);
  readonly #now = signal(0);

  readonly formatDuration = formatDuration;
  readonly statusLabel = statusLabel;
  readonly percentOf = percentOf;
  readonly formatAxisTick = formatAxisTick;

  constructor() {
    effect((onCleanup) => {
      if (!this.store.isRunning() || this.store.runningStepStartedAt() === null) {
        return;
      }
      this.#now.set(this.#clock());
      const timer = setInterval(() => this.#now.set(this.#clock()), TICK_MS);
      onCleanup(() => clearInterval(timer));
    });
  }

  /** Run target the history is matched against: the saved run's, or the current selection's. */
  readonly targetId = computed(() => {
    const saved = this.store.viewingHistoryRun();
    if (saved) {
      return saved.pipelineId;
    }
    return this.store.mode() === 'pipeline'
      ? this.store.selectedPipelineId()
      : agentTargetId(this.store.selectedAgentId());
  });

  readonly listLabel = computed(() =>
    this.targetId().startsWith(agentTargetId('')) ? 'Etapa del agente' : 'Etapas del pipeline',
  );

  readonly medians = computed(() =>
    stageMedians(this.store.runs(), this.targetId(), this.store.steps(), this.store.activeRunId()),
  );

  readonly hasMedian = computed(() => this.medians().some((m) => m.medianMs !== null));

  /**
   * Pending stages are projected before and during a run, not after it ended (with a final status,
   * or with a stream that closed after some stages ran).
   */
  readonly projectPending = computed(
    () =>
      this.store.isRunning() ||
      (this.store.runStatus() === null && this.store.steps().every((s) => s.status === 'PENDING')),
  );

  readonly #runningIndex = computed(() => this.store.steps().findIndex((s) => s.status === 'RUNNING'));

  readonly #elapsedMs = computed(() => {
    const startedAt = this.store.runningStepStartedAt();
    if (this.#runningIndex() < 0 || startedAt === null) {
      return null;
    }
    return Math.max(0, this.#now() - startedAt);
  });

  readonly #layout = computed(() => {
    const medians = this.medians();
    return layoutStages(
      this.store.steps().map((step, i) => ({
        status: step.status,
        durationMs: step.durationMs,
        medianMs: medians[i]?.medianMs ?? null,
      })),
      { runningElapsedMs: this.#elapsedMs(), projectPending: this.projectPending() },
    );
  });

  /** Position of the "ahora" marker on the scale, while a stage is running. */
  readonly nowMs = computed(() => {
    const running = this.#runningIndex();
    const layout = this.#layout()[running];
    return layout ? layout.startMs + (layout.barMs ?? 0) : null;
  });

  readonly domain = computed(() =>
    scaleDomain(Math.max(0, this.nowMs() ?? 0, ...this.#layout().map((l) => l.endMs))),
  );

  readonly rows = computed<WaterfallRow[]>(() => {
    const layout = this.#layout();
    const medians = this.medians();
    // A row is marked selected only while the output panel shows its output.
    const showAll = this.store.showAllSteps() || !this.store.outputVisible();
    const active = this.store.activeStepIndex();
    return this.store.steps().map((step, index) => ({
      index,
      step,
      layout: layout[index],
      median: medians[index],
      barText: this.describe(step, layout[index], medians[index]),
      medianText: this.medianText(medians[index]),
      selected: !showAll && active === index,
    }));
  });

  medianText(median: StageMedian): string {
    if (median.medianMs === null) {
      return 'sin mediana previa';
    }
    const runs = median.samples === 1 ? 'corrida anterior' : 'corridas anteriores';
    return `mediana ${formatDuration(median.medianMs)} de ${median.samples} ${runs}`;
  }

  private describe(step: StepViewState, layout: StageLayout, median: StageMedian): string {
    let bar: string;
    if (layout.live) {
      bar = `Desde ${formatDuration(layout.startMs)}, en curso hace ${formatDuration(layout.barMs)}`;
    } else if (layout.barMs !== null) {
      bar = `De ${formatDuration(layout.startMs)} a ${formatDuration(layout.startMs + layout.barMs)}`;
    } else if (layout.ghostMs !== null) {
      bar = `Prevista desde ${formatDuration(layout.startMs)} hasta ${formatDuration(layout.startMs + layout.ghostMs)}`;
    } else if (step.status === 'CANCELLED') {
      bar = 'Cancelada sin duración registrada';
    } else if (this.projectPending()) {
      bar = 'Sin duración';
    } else {
      bar = 'No ejecutada';
    }
    return `${bar}; ${this.medianText(median)}`;
  }
}
