import { Component, inject } from '@angular/core';
import { CatalogStore } from '../../core/state/catalog.store';
import { WorkbenchStore } from '../../core/state/workbench.store';

/** Run/action or catalog error with the catalog retry; shown on every page that can raise one. Its host has `active` while shown. */
@Component({
  selector: 'app-error-banner',
  templateUrl: './error-banner.html',
  styleUrl: './error-banner.css',
  host: { '[class.active]': 'store.errorMessage() !== null' },
})
export class ErrorBanner {
  readonly store = inject(WorkbenchStore);
  readonly catalog = inject(CatalogStore);
}
