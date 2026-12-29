import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { statusLabel } from '../../core/utils/formatters';
import { ScaleDomain } from '../../core/utils/latency';
import {
  CellStats,
  DurationTick,
  MIN_SAMPLES,
  MODEL_SLOTS,
  Observation,
  TREND_MIN_TITLE,
  TREND_TITLE,
  TimeDomain,
  eligible,
  formatDateTime,
  formatDelta,
  formatDuration,
  formatPercent,
  lowCompletion,
  observationKey,
  stackLevels,
  trendDelta,
} from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-bands/model-glyph';
import { ObservatorySparkline } from '../observatory-sparkline/observatory-sparkline';

export interface MarkKey {
  event: KeyboardEvent;
  key: string;
}

interface MarkVm {
  id: string;
  /** Position on the shared axis, % of the lane. */
  left: number;
  /** Offset from the row line, px (stacking of crowded points). */
  top: number;
  status: 'C' | 'F' | 'X';
  label: string;
  current: boolean;
  pressed: boolean;
}

/** Vertical position of the row line inside the 50 px track. */
const LINE_Y = 17;
/** Lane padding (px): the axis runs from 8 px to 10 px short of the track's right edge. */
const PAD_LEFT = 8;
const PAD_RIGHT = 10;

/**
 * One "carrera" of a stage (artboard 02): a model's name, shape and `n=`; a track with a bar from 0
 * to the median (with its value), every step as a point on a line (✕ red = failed, hollow □ =
 * cancelled) over the stage's shared axis; the trend line with its change in seconds; and the
 * completion rate (red with ✕ under 80 %). A model with n < 3 is hollow, with "n<3" and no median.
 * Every point is a button (roving tabindex); hover, focus, click and keys go up to the chart.
 */
@Component({
  selector: 'app-observatory-race',
  imports: [ModelGlyph, ObservatorySparkline],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-m]': 'slot()' },
  templateUrl: './observatory-race.html',
  styleUrl: './observatory-race.css',
})
export class ObservatoryRace {
  readonly cell = input.required<CellStats>();
  /** Every step of the cell (any status), oldest first. */
  readonly series = input.required<readonly Observation[]>();
  readonly stageName = input.required<string>();
  /** Stable model index (`ObservatoryModel.index`). */
  readonly index = input.required<number>();
  readonly best = input(false);
  readonly domain = input.required<ScaleDomain | null>();
  readonly ticks = input.required<readonly DurationTick[]>();
  readonly time = input.required<TimeDomain | null>();
  /** Width of the track in px (stacking of crowded points and the side of the median label). */
  readonly width = input(700);
  readonly pinnedKey = input<string | null>(null);
  /** The point that holds the tab stop of the stage. */
  readonly currentKey = input<string | null>(null);

  readonly markEnter = output<string>();
  readonly markLeave = output<string>();
  readonly markFocus = output<string>();
  readonly markClick = output<string>();
  readonly markKeydown = output<MarkKey>();

  readonly trendTitle = TREND_TITLE;
  readonly slot = computed(() => ((this.index() % MODEL_SLOTS) + MODEL_SLOTS) % MODEL_SLOTS);
  readonly enough = computed(() => this.cell().n >= MIN_SAMPLES && this.cell().median !== null);
  readonly low = computed(() => lowCompletion(this.cell()));
  readonly nText = computed(() => {
    const c = this.cell();
    return `n=${c.n}${c.observed > c.n ? `/${c.observed}` : ''}`;
  });
  readonly rateText = computed(() => (this.cell().observed > 0 ? formatPercent(this.cell().rate) : '—'));

  readonly delta = computed(() => trendDelta(this.series()));
  readonly deltaText = computed(() => formatDelta(this.delta()));
  readonly deltaTitle = computed(() => (this.delta() === null ? TREND_MIN_TITLE : TREND_TITLE));
  readonly trendLabel = computed(() => {
    const d = this.delta();
    return `Evolución de ${this.cell().model} en ${this.stageName()}${d === null ? ': datos insuficientes' : `: la mediana cambia ${formatDelta(d)}`}`;
  });

  readonly label = computed(() => {
    const c = this.cell();
    return `${c.model} en ${this.stageName()}: ${c.observed} ejecuciones${this.enough() ? `, mediana ${formatDuration(c.median)}` : ', n<3'}`;
  });

  private pct(ms: number): number {
    const d = this.domain();
    return d ? Math.min(100, Math.max(0, (ms / d.maxMs) * 100)) : 0;
  }

  readonly gridLines = computed(() => this.ticks().map((t) => this.pct(t.ms)));

  readonly bar = computed(() => {
    const c = this.cell();
    if (!this.enough() || !this.domain()) {
      return null;
    }
    const left = this.pct(c.median!);
    // The value sits to the right of the median unless it would run out of the track.
    const lane = Math.max(1, this.width() - PAD_LEFT - PAD_RIGHT);
    const right = PAD_LEFT + (left / 100) * lane + 56 < this.width();
    return { left, right, text: formatDuration(c.median), solid: eligible(c) };
  });

  readonly marks = computed<MarkVm[]>(() => {
    const d = this.domain();
    const series = this.series();
    const lane = Math.max(1, this.width() - PAD_LEFT - PAD_RIGHT);
    const lefts = series.map((o) => (d ? this.pct(o.durationMs) : 0));
    const levels = stackLevels(lefts.map((l) => (l / 100) * lane));
    const pinned = this.pinnedKey();
    const current = this.currentKey();
    return series.map((o, i) => ({
      id: observationKey(o),
      left: lefts[i],
      top: LINE_Y + levels[i],
      status: o.status === 'COMPLETED' ? 'C' : o.status === 'FAILED' ? 'F' : 'X',
      label:
        `${o.model}, ${o.displayName}, ${formatDateTime(o.createdAt)}, ${formatDuration(o.durationMs)}, ` +
        `${statusLabel(o.status).toLowerCase()}, ejecución ${o.runId}`,
      current: observationKey(o) === current,
      pressed: observationKey(o) === pinned,
    }));
  });
}
