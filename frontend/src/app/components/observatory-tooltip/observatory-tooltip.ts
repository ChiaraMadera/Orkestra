import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  MODEL_SLOTS,
  Observation,
  TooltipPlacement,
  formatDateTime,
  formatDuration,
  observationKey,
  placeTooltip,
  shortRunId,
} from '../../core/utils/observatory';
import { ModelGlyph } from '../observatory-bands/model-glyph';
import { StatusMark } from '../observatory-log/status-mark';

/**
 * Detail of one observation, shown on hover, keyboard focus or tap of a mark: model, stage, run id as
 * a link to `/historial/:id`, date and time, duration and status (✓ ✕ □ and the word). It sits right
 * after the plot of its band in the DOM (so Tab from the band's mark reaches the link) and is fixed
 * in the viewport: above the mark, flipped below near the top edge, always inside the viewport.
 */
@Component({
  selector: 'app-observatory-tooltip',
  imports: [RouterLink, ModelGlyph, StatusMark],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'tip',
    role: 'group',
    'aria-label': 'Detalle de la observación',
    '[class.above]': "place()?.placement === 'above'",
    '[class.below]': "place()?.placement === 'below'",
    '[class.placed]': 'place() !== null',
    '[style.left.px]': 'place()?.x',
    '[style.top.px]': 'place()?.y',
    '(window:scroll)': 'reposition()',
    '(window:resize)': 'reposition()',
  },
  templateUrl: './observatory-tooltip.html',
  styleUrl: './observatory-tooltip.css',
})
export class ObservatoryTooltip {
  readonly observation = input.required<Observation>();
  /** Stable model index (`ObservatoryModel.index`) for its shape and hue. */
  readonly modelIndex = input.required<number>();
  readonly modelSlot = computed(() => ((this.modelIndex() % MODEL_SLOTS) + MODEL_SLOTS) % MODEL_SLOTS);
  readonly formatDateTime = formatDateTime;
  readonly formatDuration = formatDuration;
  readonly shortRunId = shortRunId;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly place = signal<TooltipPlacement | null>(null);

  constructor() {
    afterRenderEffect({
      read: () => {
        this.observation();
        this.reposition();
      },
    });
  }

  /** The mark this tooltip describes, looked up inside the band that contains it. */
  private anchor(): Element | undefined {
    const key = observationKey(this.observation());
    const scope = this.host.closest('section') ?? document;
    return Array.from(scope.querySelectorAll('.mk')).find((g) => g.getAttribute('data-k') === key);
  }

  reposition(): void {
    const anchor = this.anchor();
    if (!anchor) {
      return;
    }
    const next = placeTooltip(
      anchor.getBoundingClientRect(),
      { width: this.host.offsetWidth, height: this.host.offsetHeight },
      { width: document.documentElement.clientWidth, height: window.innerHeight },
    );
    const now = this.place();
    if (!now || now.x !== next.x || now.y !== next.y || now.placement !== next.placement) {
      this.place.set(next);
    }
  }
}
