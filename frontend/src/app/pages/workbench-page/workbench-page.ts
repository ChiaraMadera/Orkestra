import { Component, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { Composer } from '../../components/composer/composer';
import { ErrorBanner } from '../../components/error-banner/error-banner';
import { OutputPanel } from '../../components/output-panel/output-panel';
import { PipelineStage } from '../../components/pipeline-stage/pipeline-stage';
import { WorkbenchHeader } from '../../components/workbench-header/workbench-header';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Route `/`: the workbench at full width (specification column | run instrument, with the output
 * under the instrument when there is something to show) and the "Guardada · Ver en historial"
 * notice after a run is saved. Its document title follows the workbench state.
 */
@Component({
  selector: 'app-workbench-page',
  imports: [FormsModule, RouterLink, Composer, WorkbenchHeader, ErrorBanner, PipelineStage, OutputPanel],
  templateUrl: './workbench-page.html',
  styleUrl: './workbench-page.css',
})
export class WorkbenchPage {
  readonly store = inject(WorkbenchStore);

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(this.store.documentTitle()));
  }
}
