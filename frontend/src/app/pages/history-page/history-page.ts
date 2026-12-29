import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ErrorBanner } from '../../components/error-banner/error-banner';
import { HistoryPanel } from '../../components/history-panel/history-panel';
import { WorkbenchStore } from '../../core/state/workbench.store';

/**
 * Route `/historial`: the saved runs table on its own page, with a way back to the workbench.
 * Its document title comes from the route (`Historial | Orkestra`).
 */
@Component({
  selector: 'app-history-page',
  imports: [RouterLink, ErrorBanner, HistoryPanel],
  templateUrl: './history-page.html',
  styleUrl: './history-page.css',
})
export class HistoryPage {
  readonly store = inject(WorkbenchStore);
}
