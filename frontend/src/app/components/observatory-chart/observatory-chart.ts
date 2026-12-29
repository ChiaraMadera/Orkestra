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
  MIN_SAMPLES,
  Observation,
  Observatory,
  Stage,
  durationDomain,
  durationTicks,
  formatDateTime,
  formatDay,
  formatDuration,
  noBestText,
  observationKey,
  timeTicks,
} from '../../core/utils/observatory';

/** Chart size used until the host is measured (and where nothing can be measured, as in tests). */
const FALLBACK = { w: 960, h: 480 };
/** Axis band under the last stage (px). */
const AXIS_H = 28;

/** `"1. Nombre"`, cut with an ellipsis beyond 22 characters (the full text goes in a `title`). */
function stageLabel(index: number, name: string): string {
  const full = `${index + 1}. ${name}`;
  return full.length > 22 ? `${full.slice(0, 20)}…` : full;
}

interface MarkVm {
  id: string;
  obs: Observation;
  x: number;
  y: number;
  /** 0..2: hue and shape of the model (`index % 3`). */
  slot: number;
  status: 'C' | 'F' | 'X';
  label: string;
  hit: number;
  tabindex: 0 | -1;
  pressed: boolean;
  triangle: string;
}

interface MedianVm {
  model: string;
  y: number;
  slot: number;
  selected: boolean;
  title: string;
}

interface BandVm {
  stage: Stage;
  index: number;
  y0: number;
  height: number;
  /** Stage label as the wide layout draws it (cut so it never reaches the axis labels). */
  stageLabel: string;
  stageFull: string;
  aria: string;
  best: string;
  /** Slot of the best model (hue), or `null` when the stage has no "Mejor". */
  bestSlot: number | null;
  bestStat: string | null;
  selected: boolean;
  yTicks: { y: number; label: string; ms: number }[];
  marks: MarkVm[];
  medians: MedianVm[];
}

interface ChartVm {
  w: number;
  h: number;
  narrow: boolean;
  /** Plot left edge (where the stage labels end) and right edge of the time axis. */
  gl: number;
  x1: number;
  axisY: number;
  tickLen: number;
  bands: BandVm[];
  xTicks: { x: number; label: string; anchor: 'middle' | 'end' }[];
}

/**
 * The carta: one band per stage on a shared time axis, duration on Y, one mark per observed step
 * (hue and shape by model, ✕ red = failed, hollow □ = cancelled), a short median tick per model and
 * an amber ring on the selected mark. Inline SVG sized to its host. Keyboard: roving tabindex inside
 * a band (←/→/Home/End), ↑/↓ jump to the closest observation of the neighbouring band. A hidden
 * model is not drawn; "Mejor" still counts it (it comes from the view).
 */
@Component({
  selector: 'app-observatory-chart',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-chart.html',
  styleUrl: './observatory-chart.css',
})
export class ObservatoryChart {
  readonly view = input.required<Observatory>();
  readonly pipelineName = input.required<string>();
  readonly hidden = input.required<ReadonlySet<string>>();
  readonly stageId = input<string | null>(null);
  readonly model = input<string | null>(null);
  readonly selectedId = input<string | null>(null);
  readonly markSelect = output<string>();
  readonly stageSelect = output<string>();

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

  /** Visible observations (hidden models removed). */
  private readonly visible = computed(() => this.view().observations.filter((o) => !this.hidden().has(o.model)));

  readonly name = computed(
    () =>
      `Carta de observación: duración de cada paso observado, por etapa de ${this.pipelineName()} a lo largo del tiempo, ` +
      `${this.visible().length} observaciones. Flechas: moverse entre marcas de una etapa; arriba y abajo, entre etapas. ` +
      'La Bitácora, debajo, es su equivalente en texto.',
  );

  readonly layout = computed<ChartVm>(() => {
    const { w, h } = this.#size();
    const view = this.view();
    const narrow = w < 760;
    const gl = narrow ? 42 : 208;
    const gr = narrow ? 24 : 36;
    const padTop = narrow ? 28 : 12;
    const padBottom = 8;
    const count = Math.max(1, view.stages.length);
    const bandH = (h - AXIS_H) / count;
    const x0 = gl + 10;
    const x1 = w - gr;
    const time = view.time ?? { fromMs: 0, toMs: 1 };
    const X = (t: number) => x0 + ((t - time.fromMs) / (time.toMs - time.fromMs)) * (x1 - x0);
    const inner = Math.max(1, bandH - padTop - padBottom);
    const duration = durationDomain(view.observations, Math.max(2, Math.floor(inner / 30)));
    // The unit only on the top tick (less text); the rest are bare numbers.
    const ticks = duration
      ? durationTicks(duration).map((t) => ({ ...t, label: t.ms === duration.maxMs ? t.label : t.label.replace(/ (s|ms)$/, '') }))
      : [];
    const selectedId = this.selectedId();
    const hitSize = narrow ? 44 : 24;

    const bands = view.rows.map<BandVm>((row, index) => {
      const y0 = index * bandH;
      const top = y0 + padTop;
      const bottom = y0 + bandH - padBottom;
      const Y = (ms: number) => (duration ? bottom - (ms / duration.maxMs) * (bottom - top) : bottom);
      const mine = view.observations
        .filter((o) => o.stepId === row.stage.stepId && !this.hidden().has(o.model))
        .sort((a, b) => a.createdAt - b.createdAt || this.slotIndex(a.model) - this.slotIndex(b.model));
      const current = mine.find((o) => observationKey(o) === selectedId) ?? mine[mine.length - 1];
      const best = row.best;
      const bestText = best.kind === 'best' ? `Mejor: ${best.model}` : noBestText(best.reason);
      return {
        stage: row.stage,
        index,
        y0,
        height: bandH,
        stageLabel: stageLabel(index, row.stage.name),
        stageFull: `${index + 1}. ${row.stage.name}`,
        aria: `Etapa ${index + 1}, ${row.stage.name}. ${bestText}`,
        best: bestText,
        bestSlot: best.kind === 'best' ? this.slotIndex(best.model) % 3 : null,
        bestStat: best.kind === 'best' ? `${formatDuration(best.cell.median)} · n=${best.cell.n}` : null,
        selected: row.stage.stepId === this.stageId(),
        yTicks: ticks.map((t) => ({ y: Y(t.ms), label: t.label, ms: t.ms })),
        marks: mine.map<MarkVm>((o) => {
          const id = observationKey(o);
          const x = X(o.createdAt);
          const y = Y(o.durationMs);
          return {
            id,
            obs: o,
            x,
            y,
            slot: this.slotIndex(o.model) % 3,
            status: o.status === 'COMPLETED' ? 'C' : o.status === 'FAILED' ? 'F' : 'X',
            label:
              `${o.model}, ${o.displayName}, ${formatDateTime(o.createdAt)}, ${formatDuration(o.durationMs)}, ` +
              `${statusLabel(o.status).toLowerCase()}, ejecución ${o.runId}`,
            hit: hitSize,
            tabindex: current && observationKey(current) === id ? 0 : -1,
            pressed: id === selectedId,
            triangle: `M${x} ${y - 5.52}L${x + 5.29} ${y + 3.91}L${x - 5.29} ${y + 3.91}Z`,
          };
        }),
        medians: row.cells.flatMap<MedianVm>((cell, i) => {
          const model = view.models[i];
          if (this.hidden().has(model.model) || cell.n < MIN_SAMPLES || cell.median === null) {
            return [];
          }
          return [
            {
              model: model.model,
              y: Y(cell.median),
              slot: model.index % 3,
              selected: model.model === this.model(),
              title: `Mediana de ${model.model} en ${row.stage.name}: ${formatDuration(cell.median)}, n=${cell.n}`,
            },
          ];
        }),
      };
    });

    const target = Math.max(2, Math.floor((x1 - x0) / (narrow ? 62 : 84)));
    const xTicks = (view.time ? timeTicks(view.time, target) : []).map((t) => ({
      x: X(t),
      label: formatDay(t),
      anchor: (X(t) > w - 30 ? 'end' : 'middle') as 'middle' | 'end',
    }));
    return { w, h, narrow, gl, x1, axisY: h - AXIS_H, tickLen: narrow ? 14 : 24, bands, xTicks };
  });

  private slotIndex(model: string): number {
    return this.view().models.find((m) => m.model === model)?.index ?? 0;
  }

  onKeydown(event: KeyboardEvent, bandIndex: number, id: string): void {
    const bands = this.layout().bands;
    const ids = bands[bandIndex].marks.map((m) => m.id);
    const at = ids.indexOf(id);
    let target: string | undefined;
    switch (event.key) {
      case 'ArrowRight':
        target = ids[Math.min(ids.length - 1, at + 1)];
        break;
      case 'ArrowLeft':
        target = ids[Math.max(0, at - 1)];
        break;
      case 'Home':
        target = ids[0];
        break;
      case 'End':
        target = ids[ids.length - 1];
        break;
      case 'ArrowDown':
      case 'ArrowUp': {
        const dir = event.key === 'ArrowDown' ? 1 : -1;
        const from = bands[bandIndex].marks[at]?.obs.createdAt ?? 0;
        for (let i = bandIndex + dir; i >= 0 && i < bands.length && !target; i += dir) {
          let best: { d: number; id: string } | null = null;
          for (const m of bands[i].marks) {
            const d = Math.abs(m.obs.createdAt - from);
            if (best === null || d < best.d) {
              best = { d, id: m.id };
            }
          }
          target = best?.id;
        }
        break;
      }
      default:
        return;
    }
    event.preventDefault();
    if (target) {
      const el = Array.from(this.host.querySelectorAll<SVGGElement>('g.mk')).find((g) => g.getAttribute('data-k') === target);
      el?.focus();
    }
  }
}
