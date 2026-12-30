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
  viewChild,
} from '@angular/core';
import {
  MODEL_SLOTS,
  Observation,
  Observatory,
  ObservatoryRow,
  TimeDomain,
  axisTicks,
  bestSentence,
  cellSeries,
  durationDomain,
  raceOrder,
} from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-bands/model-glyph';
import { MarkKey, ObservatoryRace } from '../observatory-race/observatory-race';
import { ObservatoryTooltip } from '../observatory-tooltip/observatory-tooltip';

/** Track width used until the host is measured (and where nothing can be measured, as in tests). */
const FALLBACK_WIDTH = 700;

/**
 * One stage of the column: its number and name, the answer sentence ("Mejor: <modelo> · <mediana> ·
 * n=<n>" plus a gray clause when a faster model was excluded by the 80 % rule, or why there is no
 * winner), the shared 0–N s axis and one race per model. It also holds the tooltip of its points
 * (right after the races in the DOM, so Tab from a point reaches its link).
 */
@Component({
  selector: 'app-observatory-stage',
  imports: [ModelGlyph, ObservatoryRace, ObservatoryTooltip],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './observatory-stage.html',
  styleUrl: './observatory-stage.css',
})
export class ObservatoryStage {
  readonly view = input.required<Observatory>();
  readonly row = input.required<ObservatoryRow>();
  readonly index = input.required<number>();
  /** Time axis of the trend lines. */
  readonly time = input.required<TimeDomain | null>();
  /** The observation whose tooltip is open, if it belongs to this stage. */
  readonly active = input<Observation | null>(null);
  readonly pinnedKey = input<string | null>(null);
  /** The point that holds the tab stop of the stage. */
  readonly currentKey = input<string | null>(null);

  readonly markEnter = output<string>();
  readonly markLeave = output<string>();
  readonly markFocus = output<string>();
  readonly markClick = output<string>();
  readonly markKeydown = output<MarkKey>();
  readonly tipEnter = output<void>();
  readonly tipLeave = output<void>();

  private readonly axisTrack = viewChild<ElementRef<HTMLElement>>('axis');
  readonly width = signal(FALLBACK_WIDTH);

  readonly sentence = computed(() => bestSentence(this.row().best, this.row().cells));
  readonly sentenceModelIndex = computed(() => {
    const s = this.sentence();
    return s.kind === 'best' ? this.modelIndex(s.model) : 0;
  });
  readonly sentenceModelSlot = computed(() => ((this.sentenceModelIndex() % MODEL_SLOTS) + MODEL_SLOTS) % MODEL_SLOTS);

  private readonly stageObservations = computed(() =>
    this.view().observations.filter((o) => o.stepId === this.row().stage.stepId),
  );

  /** One duration scale per stage, shared by every model (failed and cancelled steps included). */
  readonly domain = computed(() => durationDomain(this.stageObservations(), 6));
  readonly ticks = computed(() => {
    const d = this.domain();
    return d ? axisTicks(d) : [];
  });
  readonly tickLeft = (ms: number) => {
    const d = this.domain();
    return d ? (ms / d.maxMs) * 100 : 0;
  };

  readonly races = computed(() => {
    const row = this.row();
    const best = row.best.kind === 'best' ? row.best.model : null;
    return raceOrder(row.cells).map((cell) => ({
      cell,
      index: this.modelIndex(cell.model),
      best: cell.model === best,
      series: cellSeries(this.view().observations, row.stage.stepId, cell.model),
    }));
  });

  readonly groupLabel = computed(
    () =>
      `Etapa ${this.row().stage.name}: una fila por modelo, cada ejecución un punto. ` +
      'Flechas: izquierda y derecha entre ejecuciones, arriba y abajo entre modelos.',
  );

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      const el = this.axisTrack()?.nativeElement;
      if (!el) {
        return;
      }
      const measure = () => {
        const w = el.clientWidth;
        if (w >= 50 && Math.abs(w - this.width()) > 1) {
          this.width.set(w);
        }
      };
      measure();
      if (typeof ResizeObserver !== 'undefined') {
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        destroyRef.onDestroy(() => observer.disconnect());
      }
    });
  }

  modelIndex(model: string): number {
    return this.view().models.find((m) => m.model === model)?.index ?? 0;
  }
}
