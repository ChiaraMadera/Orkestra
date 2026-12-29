import { Component, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatSeconds, statusLabel } from '../../core/utils/formatters';
import { SavedRunBanner } from '../saved-run-banner/saved-run-banner';

/** Workbench heading: title, saved-run banner (with "Nueva ejecución") and the final run summary. */
@Component({
  selector: 'div[app-workbench-header]',
  imports: [SavedRunBanner],
  templateUrl: './workbench-header.html',
  styleUrl: './workbench-header.css',
  host: { class: 'main-header' },
})
export class WorkbenchHeader {
  readonly store = inject(WorkbenchStore);
  readonly formatSeconds = formatSeconds;
  readonly statusLabel = statusLabel;
}
