import { Component, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatDuration, formatTimestamp, statusLabel } from '../../core/utils/formatters';

/** Sidebar with the saved runs list, refresh action and "new run" shortcut. */
@Component({
  selector: 'aside[app-history-panel]',
  templateUrl: './history-panel.html',
  styleUrl: './history-panel.css',
  host: { class: 'history-panel', 'aria-label': 'Historial de ejecuciones' },
})
export class HistoryPanel {
  readonly store = inject(WorkbenchStore);
  readonly formatDuration = formatDuration;
  readonly formatTimestamp = formatTimestamp;
  readonly statusLabel = statusLabel;
}
