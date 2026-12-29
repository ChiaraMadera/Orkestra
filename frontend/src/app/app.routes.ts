import { Routes } from '@angular/router';
import { HistoryPage } from './pages/history-page/history-page';
import { RunDetailPage } from './pages/run-detail-page/run-detail-page';
import { WorkbenchPage } from './pages/workbench-page/workbench-page';

/**
 * `/` is the workbench (its title follows the workbench state, see `WorkbenchPage`); `/historial`
 * the saved runs; `/historial/:id` one saved run (its title follows the run, see `RunDetailPage`).
 * Any other path goes back to the workbench.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', component: WorkbenchPage },
  { path: 'historial', component: HistoryPage, title: 'Historial | Orkestra' },
  { path: 'historial/:id', component: RunDetailPage },
  { path: '**', redirectTo: '' },
];
