import { Component, inject } from '@angular/core';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Specification column: target selector, prompt textarea (Ctrl/Cmd+Enter runs), quick presets
 * and run/cancel controls. The host `<form>` and its `ngSubmit` binding live in the parent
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

  onTextareaKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && this.store.canSubmit()) {
      event.preventDefault();
      void this.store.execute();
    }
  }
}
