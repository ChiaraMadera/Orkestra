import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ObservatoryChart } from '../../components/observatory-chart/observatory-chart';
import { ObservatoryData } from '../../components/observatory-data/observatory-data';
import { ObservatoryFilters, PipelineOption } from '../../components/observatory-filters/observatory-filters';
import { CatalogStore } from '../../core/state/catalog.store';
import { HistoryStore } from '../../core/state/history.store';
import { AnnouncerStore } from '../../core/state/announcer.store';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { CLOCK } from '../../core/utils/clock';
import { Period, buildObservatory, formatDayYear, trendDomain } from '../../core/utils/observatory';

const PERIOD_TEXT: Record<Period, string> = {
  '7d': 'the last 7 days',
  '30d': 'the last 30 days',
  all: 'all history',
};

/** What the page shows under the filters. */
type PlotState = 'loading' | 'error' | 'no-runs' | 'pipeline-empty' | 'period-empty' | 'ok';

/**
 * Route `/observatorio`: the Observatorio as one reading column (S12, artboard 02). The filters as an
 * editable sentence, then one block per stage (its answer sentence and one "carrera" per model) and
 * "Ver datos" folded under them. Every persisted step of a run is an observation, every model an
 * instrument, every stage a block. The page owns the filters (pipeline, period); the data comes from
 * the store's already loaded history (`GET /api/runs`). Its document title comes from the route.
 */
@Component({
  selector: 'app-observatory-page',
  imports: [RouterLink, ObservatoryFilters, ObservatoryChart, ObservatoryData],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-page.html',
  styleUrl: './observatory-page.css',
})
export class ObservatoryPage {
  readonly store = inject(WorkbenchStore);
  readonly announcer = inject(AnnouncerStore);
  readonly history = inject(HistoryStore);
  private readonly catalog = inject(CatalogStore);
  private readonly clock = inject(CLOCK);
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  readonly #pipelineChoice = signal<string | null>(null);
  readonly period = signal<Period>('30d');

  /** Pipelines of the catalog plus any other (non-agent) target found in the history. */
  readonly pipelineOptions = computed<PipelineOption[]>(() => {
    const options = this.catalog.pipelines().map((p) => ({
      id: p.id,
      name: p.displayName,
      label: p.steps.length > 0 ? p.steps.map((s) => s.displayName).join(' → ') : p.displayName,
    }));
    const known = new Set(options.map((o) => o.id));
    for (const run of this.history.runs()) {
      if (!run.pipelineId.startsWith('agent:') && !known.has(run.pipelineId)) {
        known.add(run.pipelineId);
        const name = this.store.runName(run);
        options.push({ id: run.pipelineId, name, label: name });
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
    for (const run of this.history.runs()) {
      const at = Date.parse(run.createdAt);
      if (options.some((o) => o.id === run.pipelineId) && !Number.isNaN(at) && (newest === null || at > newest.at)) {
        newest = { id: run.pipelineId, at };
      }
    }
    return newest?.id ?? options[0]?.id ?? '';
  });

  readonly pipelineName = computed(() => this.pipelineOptions().find((o) => o.id === this.pipelineId())?.name ?? '');

  readonly view = computed(() =>
    buildObservatory(this.history.runs(), { pipelineId: this.pipelineId(), period: this.period(), now: this.clock() }),
  );

  /** Time axis of the trend lines (period start … now). */
  readonly trendTime = computed(() => trendDomain(this.view().observations, this.period(), this.clock()));

  readonly state = computed<PlotState>(() => {
    if (this.history.runs().length === 0) {
      if (this.history.historyError()) {
        return 'error';
      }
      return this.history.loadingHistory() || !this.history.historyLoaded() ? 'loading' : 'no-runs';
    }
    const empty = this.view().empty;
    return empty === 'no-runs' ? 'pipeline-empty' : empty === 'no-period-data' ? 'period-empty' : 'ok';
  });

  readonly ready = computed(() => this.state() === 'ok');
  readonly periodText = computed(() => PERIOD_TEXT[this.period()]);

  /** Date of the pipeline's newest run (whole history), for the empty-period state. */
  readonly lastRunText = computed(() => {
    const last = this.view().lastObservationAt;
    return last === null ? null : formatDayYear(last);
  });

  /** The way out of an empty period: a wider one. */
  readonly widerPeriod = computed<{ period: Period; label: string }>(() =>
    this.period() === '30d'
      ? { period: 'all', label: 'View all history' }
      : { period: '30d', label: 'View last 30 days' },
  );

  selectPipeline(id: string): void {
    this.#pipelineChoice.set(id);
    this.announceFilter();
  }

  selectPeriod(period: Period): void {
    this.period.set(period);
    this.announceFilter();
  }

  widen(): void {
    this.selectPeriod(this.widerPeriod().period);
    this.main().nativeElement.focus({ preventScroll: true });
  }

  retry(): void {
    void this.history.refreshHistory();
    this.main().nativeElement.focus({ preventScroll: true });
  }

  private announceFilter(): void {
    const view = this.view();
    const name = this.pipelineName();
    const period = this.periodText();
    const { observations, runs } = view.counts;
    if (observations === 0) {
      this.announcer.announce(`${name}: no runs in ${period}.`);
      return;
    }
    const obs = observations === 1 ? '1 observation' : `${observations} observations`;
    const ex = runs === 1 ? '1 run' : `${runs} runs`;
    this.announcer.announce(`${name}, ${period}: ${obs} from ${ex}.`);
  }
}
