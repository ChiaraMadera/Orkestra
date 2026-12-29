import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter, map } from 'rxjs';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { ThemeService } from '../../core/services/theme.service';
import { statusLabel } from '../../core/utils/formatters';

/**
 * Top bar: brand, execution-mode switch, model picker, run-lock note, the history access
 * ("Historial · N" with the last run's status, a link to `/historial`) and theme toggle.
 */
@Component({
  selector: 'header[app-topbar]',
  imports: [FormsModule, RouterLink, RouterLinkActive],
  templateUrl: './topbar.html',
  styleUrl: './topbar.css',
  host: { class: 'topbar' },
})
export class Topbar {
  readonly store = inject(WorkbenchStore);
  readonly theme = inject(ThemeService);
  readonly statusLabel = statusLabel;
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

  /** The most recent saved run (the history lists newest first). */
  readonly lastRun = computed(() => this.store.runs()[0] ?? null);

  /** Count is shown once the history has loaded at least once. */
  readonly runCount = computed(() => (this.store.historyLoaded() ? this.store.runs().length : null));

  readonly historyLinkLabel = computed(() => {
    const n = this.runCount();
    if (n === null) {
      return 'Historial';
    }
    const count = n === 1 ? '1 ejecución' : `${n} ejecuciones`;
    const last = this.lastRun();
    return last ? `Historial, ${count}, última: ${statusLabel(last.status)}` : `Historial, ${count}`;
  });
}
