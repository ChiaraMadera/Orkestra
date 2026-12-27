import { Component, inject, input } from '@angular/core';
import { StepViewState } from '../../core/models/api.models';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatDuration, lineCount, statusLabel } from '../../core/utils/formatters';

/** Output panel of a single stage: header metrics, copy action and streamed output. */
@Component({
  selector: 'article[app-stage-output]',
  templateUrl: './stage-output.html',
  styleUrl: './stage-output.css',
  host: { class: 'output-panel', '[attr.data-status]': 'step().status' },
})
export class StageOutput {
  readonly store = inject(WorkbenchStore);
  readonly step = input.required<StepViewState>();
  readonly index = input.required<number>();
  readonly formatDuration = formatDuration;
  readonly lineCount = lineCount;
  readonly statusLabel = statusLabel;
}
