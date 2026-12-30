import { HttpErrorResponse } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Title } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, map } from 'rxjs';
import { OutputPanel } from '../../components/output-panel/output-panel';
import { PipelineStage } from '../../components/pipeline-stage/pipeline-stage';
import { ApiService } from '../../core/services/api.service';
import { RUN_VIEW } from '../../core/state/run-view';
import { AnnouncerStore } from '../../core/state/announcer.store';
import { RunStore } from '../../core/state/run.store';
import { WorkbenchStore } from '../../core/state/workbench.store';
import { formatSeconds, formatTimestamp, statusLabel } from '../../core/utils/formatters';
import { SavedRunView } from './saved-run-view';

export type RunDetailState = 'loading' | 'loaded' | 'not-found' | 'error';

/**
 * Route `/historial/:id`: one saved run on its own page (S2), loaded by id into page-local state
 * ({@link SavedRunView}): summary, specification, the read-only waterfall (medians exclude
 * the run) and the stage outputs. Loading, not-found and error-with-retry states. The workbench
 * store is only read (catalog names, history) or asked to announce; its run state is never touched,
 * except by the explicit "Usar esta especificación" action, which sets prompt and target only.
 */
@Component({
  selector: 'app-run-detail-page',
  imports: [RouterLink, PipelineStage, OutputPanel],
  providers: [SavedRunView, { provide: RUN_VIEW, useExisting: SavedRunView }],
  templateUrl: './run-detail-page.html',
  styleUrl: './run-detail-page.css',
})
export class RunDetailPage {
  readonly store = inject(WorkbenchStore);
  readonly liveRun = inject(RunStore);
  readonly announcer = inject(AnnouncerStore);
  readonly view = inject(SavedRunView);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly formatSeconds = formatSeconds;
  readonly formatTimestamp = formatTimestamp;
  readonly statusLabel = statusLabel;

  readonly #state = signal<RunDetailState>('loading');
  readonly state = this.#state.asReadonly();
  #destroyed = false;

  readonly id = toSignal(this.route.paramMap.pipe(map((params) => params.get('id') ?? '')), {
    initialValue: this.route.snapshot.paramMap.get('id') ?? '',
  });

  /** The run's target as currently named in the catalog (stored name when unknown). */
  readonly name = computed(() => {
    const detail = this.view.detail();
    return detail ? this.store.runName(detail) : '';
  });

  readonly heading = computed(() => {
    switch (this.state()) {
      case 'loading':
        return 'Loading run…';
      case 'not-found':
        return 'Run not found';
      case 'error':
        return 'Could not load run';
      default:
        return this.name();
    }
  });

  constructor() {
    const title = inject(Title);
    effect(() => title.setTitle(`${this.heading()} — History | Orkestra`));
    effect(() => {
      const id = this.id();
      untracked(() => void this.load(id));
    });
    inject(DestroyRef).onDestroy(() => (this.#destroyed = true));
  }

  retry(): void {
    void this.load(this.id());
  }

  /** Copies the saved prompt and target into the workbench (never runs) and goes there. */
  useSpecification(): void {
    const detail = this.view.detail();
    if (detail && this.store.useSpecification(detail)) {
      void this.router.navigateByUrl('/');
    }
  }

  private async load(id: string): Promise<void> {
    this.#state.set('loading');
    this.view.show(null);
    try {
      const detail = await firstValueFrom(this.api.getRun(id));
      if (this.#destroyed || id !== this.id()) {
        return;
      }
      this.view.show(detail);
      this.#state.set('loaded');
      this.announcer.announce(`Run loaded: ${this.store.runName(detail)}.`);
    } catch (error) {
      if (this.#destroyed || id !== this.id()) {
        return;
      }
      if (error instanceof HttpErrorResponse && error.status === 404) {
        this.#state.set('not-found');
        this.announcer.announce('Run not found.');
      } else {
        this.#state.set('error');
        this.announcer.announce('Could not load run.');
      }
    }
  }
}
