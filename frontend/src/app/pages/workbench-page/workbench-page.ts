import { Component, computed, effect, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { ErrorBanner } from '../../components/error-banner/error-banner';
import { PromptBar } from '../../components/prompt-bar/prompt-bar';
import { RunColumn } from '../../components/run-column/run-column';
import { RunStore } from '../../core/state/run.store';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Route `/`: the workbench as one centered reading column (S10, T10a): the prompt and its controls
 * line, the run-level error banner and the run (header, shared time axis and one section per stage).
 * Its document title follows the workbench state.
 */
@Component({
  selector: 'app-workbench-page',
  imports: [FormsModule, PromptBar, ErrorBanner, RunColumn],
  templateUrl: './workbench-page.html',
  styleUrl: './workbench-page.css',
})
export class WorkbenchPage {
  readonly store = inject(WorkbenchStore);
  readonly run = inject(RunStore);

  /**
   * The error is already shown, as an alert, in the section of the stage that failed (its own
   * message is part of the run error): the banner would only repeat it.
   */
  readonly bannerRedundant = computed(() => {
    const message = this.store.errorMessage();
    return (
      message !== null &&
      this.run.steps().some((s) => s.status === 'FAILED' && !!s.errorMessage && message.includes(s.errorMessage))
    );
  });

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(this.store.documentTitle()));
  }
}
