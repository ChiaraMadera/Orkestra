import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { statusLabel } from '../../core/utils/formatters';
import {
  BandView,
  MIN_RATE,
  MIN_SAMPLES,
  MODEL_SLOTS,
  Observation,
  Observatory,
  ObservatoryRow,
  bestSentence,
  durationDomain,
  durationTicks,
  formatDateTime,
  formatDay,
  formatDuration,
  observationKey,
  orderMarks,
  spreadOffsets,
  timeTicks,
} from '../../core/utils/observatory';

/** Plot size used until the host is measured (and where nothing can be measured, as in tests). */
const FALLBACK = { w: 960, h: 240 };

export interface MarkKey {
  event: KeyboardEvent;
  key: string;
}

interface MarkVm {
  id: string;
  obs: Observation;
  x: number;
  y: number;
  /** 0..2: hue and shape of the model (`index % 3`). */
  slot: number;
  status: 'C' | 'F' | 'X';
  /** A model with n < 3 is drawn hollow. */
  hollow: boolean;
  label: string;
  hit: number;
  tabindex: 0 | -1;
  pressed: boolean;
  triangle: string;
}

interface ColumnVm {
  model: string;
  slot: number;
  cx: number;
  /** Left edge of the column (a separator is drawn when it is not the first one). */
  x0: number;
  first: boolean;
  nText: string;
  selected: boolean;
  tag: { text: string; title: string; best: boolean } | null;
  bar: { x1: number; x2: number; y: number; labelX: number; label: string; title: string } | null;
}

interface TickVm {
  model: string;
  slot: number;
  x1: number;
  x2: number;
  y: number;
  title: string;
}

interface PlotVm {
  w: number;
  h: number;
  narrow: boolean;
  byModel: boolean;
  /** Plot left edge (where the Y labels end), right edge of the grid and baseline. */
  gl: number;
  x1: number;
  gridX2: number;
  axisY: number;
  aria: string;
  yTicks: { y: number; label: string; ms: number }[];
  xTicks: { x: number; label: string; anchor: 'middle' | 'end' }[];
  columns: ColumnVm[];
  ticks: TickVm[];
  marks: MarkVm[];
}

/**
 * One band of the Observatorio: the plot of one stage, an inline SVG sized to its host. "Por modelo":
 * the models are columns, every observation a point with a deterministic jitter, a median bar per
 * model (n ≥ 3) with its value, "Mejor" on the winner, the name and `n=` under each column, models
 * with n < 3 hollow and dim. "En el tiempo": the time scatter with a median tick per model at the
 * right. ✕ red = failed, hollow □ = cancelled, in both. Each mark is a button (roving tabindex);
 * hover, focus, click and keys are reported to the parent, which owns the tooltip and the navigation.
 */
@Component({
  selector: 'app-observatory-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-chart.html',
  styleUrl: './observatory-chart.css',
})
export class ObservatoryChart {
  readonly view = input.required<Observatory>();
  readonly row = input.required<ObservatoryRow>();
  readonly index = input.required<number>();
  readonly mode = input.required<BandView>();
  readonly hidden = input.required<ReadonlySet<string>>();
  readonly selectedModel = input<string | null>(null);
  /** The mark whose detail is pinned (`aria-pressed`). */
  readonly pinnedKey = input<string | null>(null);
  /** The mark that holds the band's tab stop; the newest one when absent from the band. */
  readonly currentKey = input<string | null>(null);

  readonly markEnter = output<string>();
  readonly markLeave = output<string>();
  readonly markFocus = output<string>();
  readonly markClick = output<string>();
  readonly markKeydown = output<MarkKey>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  readonly #size = signal<{ w: number; h: number }>(FALLBACK);

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const measure = () => {
        const w = this.host.clientWidth;
        const h = this.host.clientHeight;
        const now = this.#size();
        if (w >= 50 && h >= 50 && (Math.abs(w - now.w) > 1 || Math.abs(h - now.h) > 1)) {
          this.#size.set({ w, h });
        }
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(this.host);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });
  }

  readonly layout = computed<PlotVm>(() => {
    const { w, h } = this.#size();
    const view = this.view();
    const row = this.row();
    const byModel = this.mode() === 'model';
    const narrow = w < 560;
    const gl = narrow ? 38 : 50;
    const gr = byModel ? (narrow ? 8 : 16) : narrow ? 42 : 50;
    const top = 22;
    const bot = h - (byModel ? (narrow ? 40 : 38) : 24);
    const x1 = w - gr;

    // One duration scale per band, shared by every model (hidden ones too, so it does not jump).
    const stageObs = view.observations.filter((o) => o.stepId === row.stage.stepId);
    const domain = durationDomain(stageObs, Math.max(2, Math.min(4, Math.floor((bot - top) / 30))));
    const ticks = domain
      ? durationTicks(domain).map((t) => ({ ...t, label: t.ms === domain.maxMs ? t.label : t.label.replace(/ (s|ms)$/, '') }))
      : [];
    const Y = (ms: number) => (domain ? bot - (ms / domain.maxMs) * (bot - top) : bot);

    // Columns and legend follow the stable model order (by sorted name: ○ □ △), not the observation count.
    const shown = view.models.filter((m) => !this.hidden().has(m.model)).sort((a, b) => a.index - b.index);
    const ordered = orderMarks(stageObs, shown.map((m) => m.model), this.mode());
    const sentence = bestSentence(row.best, row.cells);
    const cellOf = (model: string) => row.cells[view.models.findIndex((m) => m.model === model)];
    const slotOf = (model: string) => (view.models.find((m) => m.model === model)?.index ?? 0) % MODEL_SLOTS;

    const newest = ordered.reduce<Observation | null>((n, o) => (n === null || o.createdAt >= n.createdAt ? o : n), null);
    const current = ordered.find((o) => observationKey(o) === this.currentKey()) ?? newest;
    const pinned = this.pinnedKey();
    const hit = narrow ? 44 : 24;

    const markVm = (o: Observation, x: number): MarkVm => {
      const id = observationKey(o);
      const y = Y(o.durationMs);
      return {
        id,
        obs: o,
        x,
        y,
        slot: slotOf(o.model),
        status: o.status === 'COMPLETED' ? 'C' : o.status === 'FAILED' ? 'F' : 'X',
        hollow: (cellOf(o.model)?.n ?? 0) < MIN_SAMPLES,
        label:
          `${o.model}, ${o.displayName}, ${formatDateTime(o.createdAt)}, ${formatDuration(o.durationMs)}, ` +
          `${statusLabel(o.status).toLowerCase()}, ejecución ${o.runId}`,
        hit,
        tabindex: current && observationKey(current) === id ? 0 : -1,
        pressed: id === pinned,
        triangle: `M${x} ${y - 5.52}L${x + 5.29} ${y + 3.91}L${x - 5.29} ${y + 3.91}Z`,
      };
    };

    let marks: MarkVm[] = [];
    let columns: ColumnVm[] = [];
    let tickVms: TickVm[] = [];
    let xTicks: PlotVm['xTicks'] = [];

    if (byModel) {
      const cw = (x1 - gl) / Math.max(1, shown.length);
      const barHalf = narrow ? cw * 0.36 : Math.min(90, cw * 0.28);
      const half = Math.max(6, barHalf - (narrow ? 8 : 10));
      const minD = narrow ? 10 : 12;
      shown.forEach((m, ci) => {
        const cx = gl + cw * ci + cw / 2;
        const cell = cellOf(m.model);
        const mine = ordered.filter((o) => o.model === m.model);
        const offsets = spreadOffsets(mine.map((o) => Y(o.durationMs)), half, minD);
        marks = marks.concat(mine.map((o, i) => markVm(o, cx + offsets[i])));
        const enough = cell.n >= MIN_SAMPLES && cell.median !== null;
        let tag: ColumnVm['tag'] = null;
        if (!enough) {
          tag = { text: 'n<3', title: 'Menos de 3 pasos completados: sin mediana ni «Mejor»', best: false };
        } else if (sentence.kind === 'best' && sentence.model === m.model) {
          tag = { text: 'Mejor', title: 'Mejor', best: true };
        } else if (cell.rate < MIN_RATE) {
          tag = { text: '<80 %', title: 'Menos de 80 % de pasos completados: no compite por «Mejor»', best: false };
        }
        const median = formatDuration(cell.median);
        columns.push({
          model: m.model,
          slot: m.index % MODEL_SLOTS,
          cx,
          x0: gl + cw * ci,
          first: ci === 0,
          nText: `n=${cell.n}${narrow && enough ? ` · ${median}` : ''}`,
          selected: this.selectedModel() === m.model,
          tag,
          bar: enough
            ? {
                x1: cx - barHalf,
                x2: cx + barHalf,
                y: Y(cell.median!),
                labelX: cx + barHalf + 6,
                label: narrow ? '' : median,
                title: `Mediana de ${m.model} en ${row.stage.name}: ${median}, n=${cell.n}`,
              }
            : null,
        });
      });
    } else {
      const time = view.time ?? { fromMs: 0, toMs: 1 };
      const x0 = gl + 10;
      const xe = x1 - 6;
      const X = (t: number) => x0 + ((t - time.fromMs) / (time.toMs - time.fromMs)) * (xe - x0);
      marks = ordered.map((o) => markVm(o, X(o.createdAt)));
      const target = Math.max(2, Math.floor((xe - x0) / (narrow ? 64 : 96)));
      xTicks = (view.time ? timeTicks(view.time, target) : []).map((t) => ({
        x: X(t),
        label: formatDay(t),
        anchor: (X(t) > w - 24 ? 'end' : 'middle') as 'middle' | 'end',
      }));
      const slot = narrow ? 11 : 14;
      const width = narrow ? 9 : 11;
      shown.forEach((m, i) => {
        const cell = cellOf(m.model);
        if (cell.n < MIN_SAMPLES || cell.median === null) {
          return;
        }
        const xa = x1 + 6 + i * slot;
        tickVms.push({
          model: m.model,
          slot: m.index % MODEL_SLOTS,
          x1: xa,
          x2: xa + width,
          y: Y(cell.median),
          title: `Mediana de ${m.model} en ${row.stage.name}: ${formatDuration(cell.median)}, n=${cell.n}`,
        });
      });
    }

    return {
      w,
      h,
      narrow,
      byModel,
      gl,
      x1,
      gridX2: byModel ? x1 : w - 4,
      axisY: bot,
      aria:
        `Etapa ${this.index() + 1}, ${row.stage.name}: duración en segundos de cada paso observado, ` +
        `${byModel ? 'por modelo' : 'a lo largo del tiempo'}. ${sentence.text}. ` +
        'Flechas: moverse entre puntos. Debajo, «Ver datos» es su equivalente en texto.',
      yTicks: ticks.map((t) => ({ y: Y(t.ms), label: t.label, ms: t.ms })),
      xTicks,
      columns,
      ticks: tickVms,
      marks,
    };
  });
}
