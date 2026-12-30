import { Component, computed, inject } from '@angular/core';
import { RUN_VIEW } from '../../core/state/run-view';
import { StageOutput } from '../stage-output/stage-output';

/**
 * Secondary output panel under the run instrument (design 03): the output of the stage selected in the
 * waterfall, or of every stage with the show-all toggle. Reads the run from `RUN_VIEW` (live or saved).
 */
@Component({
  selector: 'section[app-output-panel]',
  imports: [StageOutput],
  templateUrl: './output-panel.html',
  styleUrl: './output-panel.css',
  host: { class: 'output-dock', 'aria-labelledby': 'output-heading' },
})
export class OutputPanel {
  readonly view = inject(RUN_VIEW);

  readonly heading = computed(() => {
    const visible = this.view.visibleSteps();
    if (visible.length === 0) {
      return 'Output';
    }
    if (visible.length > 1) {
      return `Output · ${visible.length} stages`;
    }
    return `Output · ${visible[0].step.displayName}`;
  });
}
