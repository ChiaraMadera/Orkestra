import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Composer } from './components/composer/composer';
import { HistoryPanel } from './components/history-panel/history-panel';
import { OutputPanel } from './components/output-panel/output-panel';
import { PipelineStage } from './components/pipeline-stage/pipeline-stage';
import { Topbar } from './components/topbar/topbar';
import { WorkbenchHeader } from './components/workbench-header/workbench-header';
import { PromptPreset, WorkbenchStore } from './core/state/workbench.store';
import { ThemeService } from './core/services/theme.service';

export type { PromptPreset } from './core/state/workbench.store';

/**
 * App shell: layout, skip link, error banner and the single live-region announcer.
 * Workbench state lives in {@link WorkbenchStore}, provided here and shared by the view components.
 */
@Component({
  selector: 'app-root',
  imports: [FormsModule, Topbar, HistoryPanel, WorkbenchHeader, Composer, PipelineStage, OutputPanel],
  providers: [WorkbenchStore],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  readonly store = inject(WorkbenchStore);

  // Facade kept for app.spec.ts: `theme`, `presets`, `promptInput` and `applyPreset` only
  // delegate to ThemeService / WorkbenchStore. The view components use the store directly.
  readonly theme = inject(ThemeService);

  /** Examples of the selected target (see `WorkbenchStore.presets`). */
  get presets(): readonly PromptPreset[] {
    return this.store.presets();
  }
  readonly promptInput = this.store.promptInput;

  ngOnInit(): void {
    this.store.init();
  }

  applyPreset(preset: PromptPreset): void {
    this.store.applyPreset(preset);
  }
}
