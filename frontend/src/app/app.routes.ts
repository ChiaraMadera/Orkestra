import { Routes } from '@angular/router';
import { WorkbenchPage } from './pages/workbench-page/workbench-page';

/**
 * `/` is the workbench (its title follows the workbench state, see `WorkbenchPage`); `/historial`
 * the saved runs; `/historial/:id` one saved run (its title follows the run, see `RunDetailPage`);
 * `/observatorio` the Observatorio (which model performs best per stage).
 * History, run detail and Observatory are lazy-loaded to keep the initial bundle small.
 * Any other path goes back to the workbench.
 */
export const routes: Routes = [
  { path: '', pathMatch: 'full', component: WorkbenchPage },
  {
    path: 'historial',
    loadComponent: () => import('./pages/history-page/history-page').then((m) => m.HistoryPage),
    title: 'History | Orkestra',
  },
  {
    path: 'historial/:id',
    loadComponent: () =>
      import('./pages/run-detail-page/run-detail-page').then((m) => m.RunDetailPage),
  },
  {
    path: 'observatorio',
    loadComponent: () =>
      import('./pages/observatory-page/observatory-page').then((m) => m.ObservatoryPage),
    title: 'Observatory | Orkestra',
  },
  { path: '**', redirectTo: '' },
];
