import { Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Topbar } from './components/topbar/topbar';
import { RUN_VIEW } from './core/state/run-view';
import { PromptPreset, WorkbenchStore } from './core/state/workbench.store';
import { ThemeService } from './core/services/theme.service';

export type { PromptPreset } from './core/state/workbench.store';

/** Heading the skip link targets on each route (the page's `h1`, focusable with tabindex=-1). */
const HISTORY_HEADING_ID = 'history-page-heading';
const RUN_DETAIL_HEADING_ID = 'run-detail-heading';
const WORKBENCH_HEADING_ID = 'workbench-heading';
const OBSERVATORY_HEADING_ID = 'observatory-heading';

/**
 * App shell: top bar, skip link, the routed page (`/` workbench, `/historial` history,
 * `/historial/:id` saved run) and the
 * single live-region announcer. Workbench state lives in {@link WorkbenchStore}, provided here once
 * so it is shared by every page and survives navigation. On each navigation after the first, focus
 * moves to the new page's heading.
 */
@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Topbar],
  // The workbench's live run is the default RUN_VIEW; the run detail page provides its own.
  providers: [WorkbenchStore, { provide: RUN_VIEW, useExisting: WorkbenchStore }],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements OnInit {
  readonly store = inject(WorkbenchStore);

  // Facade kept for app.spec.ts: `theme`, `presets`, `promptInput` and `applyPreset` only
  // delegate to ThemeService / WorkbenchStore. The view components use the store directly.
  readonly theme = inject(ThemeService);

  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly #url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  /** Id of the current page's heading, the skip link's target. */
  readonly mainHeadingId = computed(() => {
    const path = this.#url().split(/[?#]/)[0];
    if (path.startsWith('/historial/')) {
      return RUN_DETAIL_HEADING_ID;
    }
    if (path === '/observatorio') {
      return OBSERVATORY_HEADING_ID;
    }
    return path === '/historial' ? HISTORY_HEADING_ID : WORKBENCH_HEADING_ID;
  });

  readonly skipLabel = computed(() => {
    switch (this.mainHeadingId()) {
      case HISTORY_HEADING_ID:
        return 'Saltar al historial';
      case RUN_DETAIL_HEADING_ID:
        return 'Saltar a la ejecución';
      case OBSERVATORY_HEADING_ID:
        return 'Saltar al observatorio';
      default:
        return 'Saltar al área de trabajo';
    }
  });

  /** Examples of the selected target (see `WorkbenchStore.presets`). */
  get presets(): readonly PromptPreset[] {
    return this.store.presets();
  }
  readonly promptInput = this.store.promptInput;

  constructor() {
    let firstNavigation = true;
    const subscription = this.router.events
      .pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => {
        if (firstNavigation) {
          // The initial load keeps the browser's default focus (so the skip link is the first stop).
          firstNavigation = false;
          return;
        }
        afterNextRender({ write: () => this.focusMainHeading() }, { injector: this.injector });
      });
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  ngOnInit(): void {
    this.store.init();
  }

  applyPreset(preset: PromptPreset): void {
    this.store.applyPreset(preset);
  }

  /** Skip link: focus the page heading in place (a bare `#id` href would leave `/historial` for `/`). */
  skipToMain(event: Event): void {
    event.preventDefault();
    this.focusMainHeading();
  }

  private focusMainHeading(): void {
    const heading = this.host.nativeElement.querySelector<HTMLElement>(`#${this.mainHeadingId()}`);
    heading?.focus();
  }
}
