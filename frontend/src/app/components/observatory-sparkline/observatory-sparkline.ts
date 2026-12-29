import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MODEL_SLOTS, Observation, TimeDomain } from '../../core/utils/observatory';

const W = 92;
const H = 40;

interface Dot {
  x: number;
  y: number;
}

/**
 * The trend line of a model in a stage (artboard 02, `drawTrend`): the COMPLETED steps in time order
 * as a polyline, time on X (period start … now) and duration on Y over the same scale as the stage's
 * axis. A model with n < 3 gets a dashed line with hollow points; a failed step is a small red ✕ on
 * the baseline. Decorative for the eye: its text equivalent is `label` (and the change next to it).
 */
@Component({
  selector: 'app-observatory-sparkline',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-m]': 'slot()' },
  styleUrl: './observatory-sparkline.css',
  templateUrl: './observatory-sparkline.html',
})
export class ObservatorySparkline {
  /** Every step of the cell, any status. */
  readonly series = input.required<readonly Observation[]>();
  /** Stable model index (hue and shape: `index % 3`). */
  readonly index = input.required<number>();
  readonly time = input.required<TimeDomain | null>();
  /** Top of the stage's duration axis, ms. */
  readonly maxMs = input.required<number>();
  /** n ≥ 3: otherwise dashed and hollow. */
  readonly enough = input.required<boolean>();
  readonly label = input.required<string>();

  readonly w = W;
  readonly h = H;
  readonly slot = computed(() => ((this.index() % MODEL_SLOTS) + MODEL_SLOTS) % MODEL_SLOTS);

  private readonly x = computed(() => {
    const t = this.time();
    return (at: number) => {
      const f = t && t.toMs > t.fromMs ? Math.min(1, Math.max(0, (at - t.fromMs) / (t.toMs - t.fromMs))) : 1;
      return 4 + f * (W - 10);
    };
  });

  readonly dots = computed<Dot[]>(() => {
    const x = this.x();
    const max = this.maxMs();
    return this.series()
      .filter((o) => o.status === 'COMPLETED')
      .map((o) => ({ x: x(o.createdAt), y: H - 5 - (Math.min(o.durationMs, max) / max) * (H - 12) }));
  });

  /** Points that get a mark: all of them when n < 3, else only the newest. */
  readonly marked = computed(() => (this.enough() ? this.dots().slice(-1) : this.dots()));
  readonly points = computed(() => this.dots().map((d) => `${d.x.toFixed(1)},${d.y.toFixed(1)}`).join(' '));
  readonly failures = computed(() => {
    const x = this.x();
    return this.series()
      .filter((o) => o.status === 'FAILED')
      .map((o) => x(o.createdAt));
  });
}
