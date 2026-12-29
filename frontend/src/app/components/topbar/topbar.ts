import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';

/**
 * Top bar (S7): navigation only, identical on every page. Brand, the links Workbench (`/`),
 * Historial (`/historial`, also current on `/historial/:id`) and Observatorio (`/observatorio`).
 * The mode switch and the model picker live in the workbench's
 * specification column.
 */
@Component({
  selector: 'header[app-topbar]',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
  host: { class: 'topbar' },
})
export class Topbar {
  readonly #router = inject(Router);

  readonly #path = toSignal(
    this.#router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects.split(/[?#]/)[0]),
    ),
    { initialValue: this.#router.url.split(/[?#]/)[0] },
  );

  /** `page` on the history itself; `true` (current section) on a saved run's page under it. */
  readonly historyCurrent = computed<'page' | true>(() => (this.#path() === '/historial' ? 'page' : true));
}
