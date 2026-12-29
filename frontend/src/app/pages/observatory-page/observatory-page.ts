import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ObservatoryChart } from '../../components/observatory-chart/observatory-chart';
import { ObservatoryFilters, PipelineOption } from '../../components/observatory-filters/observatory-filters';
import { ObservatoryInstruments, VisibilityChange } from '../../components/observatory-instruments/observatory-instruments';
import { ObservatoryLog } from '../../components/observatory-log/observatory-log';
import { ObservatoryReadout } from '../../components/observatory-readout/observatory-readout';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import {
  DEFAULT_BITACORA_LIMIT,
  Observation,
  Period,
  bitacora,
  buildObservatory,
  formatDay,
  formatDayYear,
  observationKey,
} from '../../core/utils/observatory';

const PERIOD_TEXT: Record<Period, string> = {
  '7d': 'los últimos 7 días',
  '30d': 'los últimos 30 días',
  all: 'todo el historial',
};

/** What the chart area shows. */
type PlotState = 'loading' | 'error' | 'no-runs' | 'pipeline-empty' | 'period-empty' | 'ok';

/**
 * Route `/observatorio`: the Observatorio (S1). Every persisted step of a run is an observation,
 * every model an instrument, every stage a band. The page owns the selection (pipeline, period,
 * stage, model, mark, hidden models) and passes it to the filters, the instruments, the chart, the
 * readout and the Bitácora. Data comes from the store's already loaded history (`GET /api/runs`).
 * Its document title comes from the route (`Observatorio | Orkestra`).
 */
@Component({
  selector: 'app-observatory-page',
  imports: [
    RouterLink,
    ObservatoryFilters,
    ObservatoryInstruments,
    ObservatoryChart,
    ObservatoryReadout,
    ObservatoryLog,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-page.html',
  styleUrl: './observatory-page.css',
})
export class ObservatoryPage {
  readonly store = inject(WorkbenchStore);
  private readonly clock = inject(CLOCK);
  private readonly carta = viewChild.required<ElementRef<HTMLElement>>('carta');

  readonly #pipelineChoice = signal<string | null>(null);
  readonly period = signal<Period>('30d');
  readonly #stageChoice = signal<string | null>(null);
  readonly #modelChoice = signal<string | null>(null);
  readonly selectedId = signal<string | null>(null);
  readonly hidden = signal<ReadonlySet<string>>(new Set());

  /** Pipelines of the catalog plus any other (non-agent) target found in the history. */
  readonly pipelineOptions = computed<PipelineOption[]>(() => {
    const options = this.store.pipelines().map((p) => ({ id: p.id, name: p.displayName }));
    const known = new Set(options.map((o) => o.id));
    for (const run of this.store.runs()) {
      if (!run.pipelineId.startsWith('agent:') && !known.has(run.pipelineId)) {
        known.add(run.pipelineId);
        options.push({ id: run.pipelineId, name: this.store.runName(run) });
      }
    }
    return options;
  });

  /** The chosen pipeline, or the one with the newest run, or the first of the list. */
  readonly pipelineId = computed(() => {
    const options = this.pipelineOptions();
    const choice = this.#pipelineChoice();
    if (choice !== null && options.some((o) => o.id === choice)) {
      return choice;
    }
    let newest: { id: string; at: number } | null = null;
    for (const run of this.store.runs()) {
      const at = Date.parse(run.createdAt);
      if (options.some((o) => o.id === run.pipelineId) && !Number.isNaN(at) && (newest === null || at > newest.at)) {
        newest = { id: run.pipelineId, at };
      }
    }
    return newest?.id ?? options[0]?.id ?? '';
  });

  readonly pipelineName = computed(() => this.pipelineOptions().find((o) => o.id === this.pipelineId())?.name ?? '');

  readonly view = computed(() =>
    buildObservatory(this.store.runs(), { pipelineId: this.pipelineId(), period: this.period(), now: this.clock() }),
  );

  readonly state = computed<PlotState>(() => {
    if (this.store.runs().length === 0) {
      if (this.store.historyError()) {
        return 'error';
      }
      return this.store.loadingHistory() || !this.store.historyLoaded() ? 'loading' : 'no-runs';
    }
    const empty = this.view().empty;
    return empty === 'no-runs' ? 'pipeline-empty' : empty === 'no-period-data' ? 'period-empty' : 'ok';
  });

  readonly ready = computed(() => this.state() === 'ok');
  readonly periodText = computed(() => PERIOD_TEXT[this.period()]);
  readonly count = computed(() => (this.ready() ? this.view().counts.observations : null));

  /** Selected stage: the chosen one if the view has it, else the first. */
  readonly stageId = computed(() => {
    const stages = this.view().stages;
    const choice = this.#stageChoice();
    return stages.find((s) => s.stepId === choice)?.stepId ?? stages[0]?.stepId ?? null;
  });

  /** Selected model: the chosen one if the view has it, else the one with most observations. */
  readonly model = computed(() => {
    const models = this.view().models;
    const choice = this.#modelChoice();
    return models.find((m) => m.model === choice)?.model ?? models[0]?.model ?? null;
  });

  /** The cells of the selected stage, aligned with `view().models` (for the instruments). */
  readonly stageCells = computed(() => this.view().rows.find((r) => r.stage.stepId === this.stageId())?.cells ?? []);

  readonly selectedObservation = computed<Observation | null>(() => {
    const id = this.selectedId();
    const o = id === null ? undefined : this.view().observations.find((x) => observationKey(x) === id);
    return o && !this.hidden().has(o.model) ? o : null;
  });

  private readonly visibleObservations = computed(() => this.view().observations.filter((o) => !this.hidden().has(o.model)));
  readonly logRows = computed(() => bitacora(this.visibleObservations(), DEFAULT_BITACORA_LIMIT));
  readonly logTotal = computed(() => this.visibleObservations().length);

  readonly logMessage = computed<string | null>(() => {
    switch (this.state()) {
      case 'error':
        return 'No se pudo cargar la bitácora. Reintentá desde la carta.';
      case 'no-runs':
      case 'pipeline-empty':
        return 'Sin observaciones.';
      case 'period-empty':
        return `Sin observaciones en ${this.periodText()}.`;
      case 'ok':
        return this.logTotal() === 0 ? 'Todos los modelos están ocultos. Activá uno en Instrumentos.' : null;
      default:
        return null;
    }
  });

  readonly readoutNote = computed<string | null>(() => {
    switch (this.state()) {
      case 'loading':
        return 'Cargando…';
      case 'error':
        return 'Sin datos: la consulta falló.';
      case 'period-empty':
        return 'Sin observaciones en este período.';
      case 'ok':
        return null;
      default:
        return 'Sin observaciones.';
    }
  });

  /** Footer status line: the span of the period's runs and how many there are. */
  readonly statusLine = computed(() => {
    switch (this.state()) {
      case 'loading':
        return 'Cargando…';
      case 'error':
        return 'Sin datos';
      case 'ok': {
        const view = this.view();
        const times = view.observations.map((o) => o.createdAt);
        return `${formatDay(Math.min(...times))} – ${formatDay(Math.max(...times))} · ${view.counts.runs} ejec.`;
      }
      default:
        return '0 ejec.';
    }
  });

  /** Date of the pipeline's newest run (whole history), for the empty-period state. */
  readonly lastRunText = computed(() => {
    const last = this.view().lastObservationAt;
    return last === null ? null : formatDayYear(last);
  });

  /** The way out of an empty period: a wider one. */
  readonly widerPeriod = computed<{ period: Period; label: string }>(() =>
    this.period() === '30d'
      ? { period: 'all', label: 'Ver todo el historial' }
      : { period: '30d', label: 'Ver últimos 30 días' },
  );

  selectPipeline(id: string): void {
    this.#pipelineChoice.set(id);
    this.#stageChoice.set(null);
    this.selectedId.set(null);
    this.announceFilter();
  }

  selectPeriod(period: Period): void {
    this.period.set(period);
    this.selectedId.set(null);
    this.announceFilter();
  }

  widen(): void {
    this.selectPeriod(this.widerPeriod().period);
    this.carta().nativeElement.focus({ preventScroll: true });
  }

  retry(): void {
    void this.store.refreshHistory();
    this.carta().nativeElement.focus({ preventScroll: true });
  }

  selectModel(model: string): void {
    this.#modelChoice.set(model);
    this.#dropMarkOutside(this.stageId(), model);
  }

  selectStage(stageId: string): void {
    this.#stageChoice.set(stageId);
    this.#dropMarkOutside(stageId, this.model());
  }

  /** A mark was clicked or focused: its stage, model and observation become the selection. */
  selectMark(id: string): void {
    const o = this.view().observations.find((x) => observationKey(x) === id);
    if (!o || this.selectedId() === id) {
      return;
    }
    this.selectedId.set(id);
    this.#stageChoice.set(o.stepId);
    this.#modelChoice.set(o.model);
  }

  setVisibility(change: VisibilityChange): void {
    const next = new Set(this.hidden());
    if (change.visible) {
      next.delete(change.model);
    } else {
      next.add(change.model);
    }
    this.hidden.set(next);
    this.store.announce(`${change.model} ${change.visible ? 'visible' : 'oculto'} en la carta.`);
  }

  /** Changing the stage or the model leaves the selected mark when it no longer belongs to them. */
  #dropMarkOutside(stageId: string | null, model: string | null): void {
    const o = this.selectedObservation();
    if (o && (o.stepId !== stageId || o.model !== model)) {
      this.selectedId.set(null);
    }
  }

  private announceFilter(): void {
    const view = this.view();
    const name = this.pipelineName();
    const period = this.periodText();
    const { observations, runs } = view.counts;
    if (observations === 0) {
      this.store.announce(`${name}: sin ejecuciones en ${period}.`);
      return;
    }
    const obs = observations === 1 ? '1 observación' : `${observations} observaciones`;
    const ex = runs === 1 ? '1 ejecución' : `${runs} ejecuciones`;
    this.store.announce(`${name}, ${period}: ${obs} de ${ex}.`);
  }
}
