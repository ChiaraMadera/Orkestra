import { Component, computed, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { StageOutput } from '../stage-output/stage-output';

/**
 * Secondary output panel under the run instrument (design 03): the output of the stage selected in the
 * waterfall, or of every stage with the show-all toggle.
 */
@Component({
  selector: 'section[app-output-panel]',
  imports: [StageOutput],
  templateUrl: './output-panel.html',
  styleUrl: './output-panel.css',
  host: { class: 'output-dock', 'aria-labelledby': 'output-heading' },
})
export class OutputPanel {
  readonly store = inject(WorkbenchStore);

  readonly heading = computed(() => {
    const visible = this.store.visibleSteps();
    if (visible.length === 0) {
      return 'Salida';
    }
    if (visible.length > 1) {
      return `Salida · ${visible.length} etapas`;
    }
    return `Salida · ${visible[0].step.displayName}`;
  });
}
