import { Component, computed, inject } from '@angular/core';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Specification column: the mode switch (Pipeline | Agente) and the model picker (S7), the target
 * selector, the prompt textarea (Ctrl/Cmd+Enter runs), quick presets and run/cancel controls. The
 * controls keep their names as visually hidden labels and, while a run is active, are disabled
 * with the reason in a `title` instead of a visible note. The host `<form>` and its `ngSubmit` binding live in the parent
 * template; `viewProviders` exposes that host `NgForm` so the named `ngModel` controls below
 * register with it (form validity/dirty state stays as it was before the split).
 */
@Component({
  selector: 'form[app-composer]',
  imports: [FormsModule],
  templateUrl: './composer.html',
  styleUrl: './composer.css',
  host: { class: 'composer-dock', 'aria-labelledby': 'composer-heading' },
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }],
})
export class Composer {
  readonly store = inject(WorkbenchStore);

  /** Tooltip of the locked controls while a run is active. */
  readonly lockReason = computed(() => (this.store.isRunning() ? 'Bloqueado durante la corrida' : null));

  onTextareaKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && this.store.canSubmit()) {
      event.preventDefault();
      void this.store.execute();
    }
  }
}
