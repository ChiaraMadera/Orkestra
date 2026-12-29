import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MODEL_SLOTS } from '../../core/utils/observatory';

/**
 * The identity of a model in the Observatorio: its hue (`--model-1..3`) and shape (○ □ △), chosen by
 * `index % 3`. Decorative: the model's name is always next to it, so it is hidden from assistive technology.
 */
@Component({
  selector: 'app-model-glyph',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-m]': 'slot()', 'aria-hidden': 'true' },
  styles: `
    :host {
      display: inline-flex;
      flex-shrink: 0;
    }
    :host([data-m='0']) {
      color: var(--model-1);
    }
    :host([data-m='1']) {
      color: var(--model-2);
    }
    :host([data-m='2']) {
      color: var(--model-3);
    }
    svg {
      display: block;
    }
  `,
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 12 12" focusable="false">
      @switch (slot()) {
        @case (0) {
          <circle cx="6" cy="6" r="4.2" fill="currentColor" />
        }
        @case (1) {
          <rect x="1.8" y="1.8" width="8.4" height="8.4" fill="currentColor" />
        }
        @default {
          <path d="M6 0.96 L10.83 9.57 L1.17 9.57 Z" fill="currentColor" />
        }
      }
    </svg>
  `,
})
export class ModelGlyph {
  /** Stable model index (`ObservatoryModel.index`); wraps beyond three. */
  readonly index = input.required<number>();
  readonly size = input(12);
  readonly slot = computed(() => ((this.index() % MODEL_SLOTS) + MODEL_SLOTS) % MODEL_SLOTS);
}
