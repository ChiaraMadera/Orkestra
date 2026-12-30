import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MODEL_SLOTS } from '../../core/utils/observatory';

/**
 * The identity of a model in the Observatorio: its hue (`--model-1..5`) and shape (○ □ △ ◇ ⬡), chosen by
 * `index % MODEL_SLOTS`. Decorative: the model's name is always next to it, so it is hidden from assistive technology.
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
    :host([data-m='3']) {
      color: var(--model-4);
    }
    :host([data-m='4']) {
      color: var(--model-5);
    }
    svg {
      display: block;
    }
  `,
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 12 12" focusable="false">
      @switch (slot()) {
        @case (0) {
          <circle cx="6" cy="6" [attr.r]="hollow() ? 3.6 : 4.2" [attr.fill]="fill()" [attr.stroke]="stroke()" stroke-width="1.6" />
        }
        @case (1) {
          <rect
            [attr.x]="hollow() ? 2.4 : 1.8"
            [attr.y]="hollow() ? 2.4 : 1.8"
            [attr.width]="hollow() ? 7.2 : 8.4"
            [attr.height]="hollow() ? 7.2 : 8.4"
            [attr.fill]="fill()"
            [attr.stroke]="stroke()"
            stroke-width="1.6"
          />
        }
        @case (2) {
          <path d="M6 0.96 L10.83 9.57 L1.17 9.57 Z" [attr.fill]="fill()" [attr.stroke]="stroke()" stroke-width="1.6" stroke-linejoin="round" />
        }
        @case (3) {
          <polygon points="6,1.2 10.8,6 6,10.8 1.2,6" [attr.fill]="fill()" [attr.stroke]="stroke()" stroke-width="1.6" stroke-linejoin="round" />
        }
        @default {
          <polygon points="6,1.2 10.2,3.6 10.2,8.4 6,10.8 1.8,8.4 1.8,3.6" [attr.fill]="fill()" [attr.stroke]="stroke()" stroke-width="1.6" stroke-linejoin="round" />
        }
      }
    </svg>
  `,
})
export class ModelGlyph {
  /** Stable model index (`ObservatoryModel.index`); wraps beyond three. */
  readonly index = input.required<number>();
  readonly size = input(12);
  /** A model with n < 3 is drawn hollow. */
  readonly hollow = input(false);
  readonly fill = computed(() => (this.hollow() ? 'var(--bg-canvas)' : 'currentColor'));
  readonly stroke = computed(() => (this.hollow() ? 'currentColor' : null));
  readonly slot = computed(() => ((this.index() % MODEL_SLOTS) + MODEL_SLOTS) % MODEL_SLOTS);
}
