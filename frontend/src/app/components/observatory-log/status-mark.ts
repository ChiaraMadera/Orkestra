import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { ExecutionStatus } from '../../core/models/api.models';
import { statusLabel } from '../../core/utils/formatters';

/** Status of a step as symbol + word, never color alone: ✓ Completado, ✕ Error, □ Cancelado (S8). */
@Component({
  selector: 'app-status-mark',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[attr.data-status]': 'status()' },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
    }
    :host([data-status='COMPLETED']) .sym {
      color: var(--status-ok);
    }
    :host([data-status='FAILED']) {
      color: var(--status-err);
    }
    :host([data-status='CANCELLED']) {
      color: var(--text-secondary);
    }
    :host([data-status='COMPLETED']) .word {
      color: var(--text-primary);
    }
  `,
  template: `<span class="sym" aria-hidden="true">{{ symbol() }}</span><span class="word">{{ label() }}</span>`,
})
export class StatusMark {
  readonly status = input.required<ExecutionStatus>();
  readonly label = () => statusLabel(this.status());
  readonly symbol = () => (this.status() === 'COMPLETED' ? '✓' : this.status() === 'FAILED' ? '✕' : '□');
}
