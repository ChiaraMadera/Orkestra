import { Component, inject } from '@angular/core';
import { WorkbenchStore } from '../../core/state/workbench.store';

/** Run/action or catalog error with the catalog retry; shown on every page that can raise one. */
@Component({
  selector: 'app-error-banner',
  templateUrl: './error-banner.html',
  styleUrl: './error-banner.css',
})
export class ErrorBanner {
  readonly store = inject(WorkbenchStore);
}
