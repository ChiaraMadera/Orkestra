import { Component, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatDuration, statusLabel } from '../../core/utils/formatters';

/** Clickable rail of pipeline stages with status, duration and connectors. */
@Component({
  selector: 'ol[app-stage-rail]',
  templateUrl: './stage-rail.html',
  styleUrl: './stage-rail.css',
  host: { class: 'pipeline-rail', 'aria-label': 'Etapas del pipeline' },
})
export class StageRail {
  readonly store = inject(WorkbenchStore);
  readonly formatDuration = formatDuration;
  readonly statusLabel = statusLabel;
}
