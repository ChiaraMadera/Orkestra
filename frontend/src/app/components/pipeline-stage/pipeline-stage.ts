import { Component, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { StageOutput } from '../stage-output/stage-output';
import { StageRail } from '../stage-rail/stage-rail';

/** Execution flow section: toolbar, stage rail and the visible stage outputs. */
@Component({
  selector: 'section[app-pipeline-stage]',
  imports: [StageRail, StageOutput],
  templateUrl: './pipeline-stage.html',
  styleUrl: './pipeline-stage.css',
  host: { class: 'pipeline-stage', 'aria-labelledby': 'steps-heading' },
})
export class PipelineStage {
  readonly store = inject(WorkbenchStore);
}
