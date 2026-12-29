import { Component, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatSeconds, statusLabel } from '../../core/utils/formatters';

/** Workbench heading: title and the final run summary. */
@Component({
  selector: 'div[app-workbench-header]',
  templateUrl: './workbench-header.html',
  styleUrl: './workbench-header.css',
  host: { class: 'main-header' },
})
export class WorkbenchHeader {
  readonly store = inject(WorkbenchStore);
  readonly formatSeconds = formatSeconds;
  readonly statusLabel = statusLabel;
}
