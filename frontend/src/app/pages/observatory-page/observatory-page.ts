import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ObservatoryBands } from '../../components/observatory-bands/observatory-bands';
import { ObservatoryData } from '../../components/observatory-data/observatory-data';
import {
  ObservatoryFilters,
  PipelineOption,
  VisibilityChange,
} from '../../components/observatory-filters/observatory-filters';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import { BandView, Period, buildObservatory, formatDay, formatDayYear } from '../../core/utils/observatory';

const PERIOD_TEXT: Record<Period, string> = {
  '7d': 'los últimos 7 días',
  '30d': 'los últimos 30 días',
  all: 'todo el historial',
};

/** What the bands area shows. */
type PlotState = 'loading' | 'error' | 'no-runs' | 'pipeline-empty' | 'period-empty' | 'ok';

/**
 * Route `/observatorio`: the Observatorio, chart first (S9, L15). A toolbar row (title, pipeline,
 * period, the model legend and the view toggle), one band per stage with its answer sentence and
 * the chart, and "Ver datos" folded under them. Every persisted step of a run is an observation,
 * every model an instrument, every stage a band. The page owns the selection (pipeline, period,
 * view, selected and hidden models); the data comes from the store's already loaded history
 * (`GET /api/runs`). Its document title comes from the route (`Observatorio | Orkestra`).
 */
@Component({
  selector: 'app-observatory-page',
  imports: [RouterLink, ObservatoryFilters, ObservatoryBands, ObservatoryData],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-page.html',
  styleUrl: './observatory-page.css',
})
export class ObservatoryPage {
  readonly store = inject(WorkbenchStore);
  private readonly clock = inject(CLOCK);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  readonly #pipelineChoice = signal<string | null>(null);
  readonly period = signal<Period>('30d');
  readonly viewMode = signal<BandView>('model');
  readonly #modelChoice = signal<string | null>(null);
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

  /** Legend order: the stable model order (sorted names, so ○ □ △ always read in the same order). */
  readonly legendModels = computed(() => [...this.view().models].sort((a, b) => a.index - b.index));

  /** The selected model (underlined in the legend), if the current view still has it. */
  readonly selectedModel = computed(() => {
    const choice = this.#modelChoice();
    return this.view().models.some((m) => m.model === choice) ? choice : null;
  });

  /** What "Ver datos" says instead of its tables when there is nothing to tabulate. */
  readonly dataMessage = computed<string | null>(() => {
    switch (this.state()) {
      case 'loading':
        return 'Cargando…';
      case 'error':
        return 'No se pudieron cargar los datos.';
      case 'no-runs':
      case 'pipeline-empty':
        return 'Sin observaciones.';
      case 'period-empty':
        return `Sin observaciones en ${this.periodText()}.`;
      default:
        return null;
    }
  });

  /** Status line: the span of the period's runs, how many runs and observations. */
  readonly statusLine = computed(() => {
    switch (this.state()) {
      case 'loading':
        return 'Cargando…';
      case 'error':
        return 'Sin datos';
      case 'ok': {
        const view = this.view();
        const times = view.observations.map((o) => o.createdAt);
        return `${formatDay(Math.min(...times))} – ${formatDay(Math.max(...times))} · ${view.counts.runs} ejec. · ${view.counts.observations} obs.`;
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
    this.announceFilter();
  }

  selectPeriod(period: Period): void {
    this.period.set(period);
    this.announceFilter();
  }

  setView(view: BandView): void {
    if (view === this.viewMode()) {
      return;
    }
    this.viewMode.set(view);
    this.store.announce(view === 'model' ? 'Vista por modelo.' : 'Vista en el tiempo.');
  }

  widen(): void {
    this.selectPeriod(this.widerPeriod().period);
    this.main().nativeElement.focus({ preventScroll: true });
  }

  retry(): void {
    void this.store.refreshHistory();
    this.main().nativeElement.focus({ preventScroll: true });
  }

  /** A click on a model's name in the legend selects it; a second click clears the selection. */
  toggleModel(model: string): void {
    this.#modelChoice.set(this.selectedModel() === model ? null : model);
  }

  /** A mark was focused or pinned: its model becomes the selected one. */
  selectModel(model: string): void {
    this.#modelChoice.set(model);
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
