import { Component, computed, inject } from '@angular/core';
import { ControlContainer, FormsModule, NgForm } from '@angular/forms';
import { CatalogStore } from '../../core/state/catalog.store';
import { RunStore } from '../../core/state/run.store';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Prompt of the Workbench column (S10, T10a): a large calm field and, under it, one quiet controls
 * line: the Pipeline | Agente tabs, the model and target selects (underlined, their names kept as
 * visually hidden labels) and the run / cancel button on the right. Ctrl/Cmd+Enter runs. While a
 * run is active the controls are disabled with the reason in a `title`. The examples of the selected
 * target are listed under the controls while idle. The host `<form>` and its `ngSubmit` binding live
 * in the page; `viewProviders` exposes that host `NgForm` so the named `ngModel` controls register
 * with it.
 */
@Component({
  selector: 'form[app-prompt-bar]',
  imports: [FormsModule],
  templateUrl: './prompt-bar.html',
  styleUrl: './prompt-bar.css',
  host: { class: 'prompt-bar', '[attr.aria-label]': "store.mode() === 'pipeline' ? 'Specification' : 'Input'" },
  viewProviders: [{ provide: ControlContainer, useExisting: NgForm }],
})
export class PromptBar {
  readonly store = inject(WorkbenchStore);
  readonly run = inject(RunStore);
  readonly catalog = inject(CatalogStore);

  /** Tooltip of the locked controls while a run is active. */
  readonly lockReason = computed(() => (this.run.isRunning() ? 'Locked while running' : null));

  onTextareaKeydown(event: KeyboardEvent): void {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && this.store.canSubmit()) {
      event.preventDefault();
      void this.store.execute();
    }
  }
}
