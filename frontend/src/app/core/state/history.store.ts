import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { RunSummaryDto } from '../models/api.models';
import { ApiService } from '../services/api.service';

/**
 * Saved-run history (`GET /api/runs`): the loaded list and its loading and error flags.
 * State is private and writable only here; views read the public read-only signals and call
 * {@link refreshHistory}. Once the store is destroyed, an in-flight load writes nothing.
 */
@Injectable({ providedIn: 'root' })
export class HistoryStore {
  private readonly api = inject(ApiService);

  readonly #runs = signal<RunSummaryDto[]>([]);
  readonly #loadingHistory = signal<boolean>(false);
  readonly #historyLoaded = signal<boolean>(false);
  readonly #historyError = signal<boolean>(false);
  #destroyed = false;

  readonly runs = this.#runs.asReadonly();
  readonly loadingHistory = this.#loadingHistory.asReadonly();
  /** `true` once a history load has succeeded at least once. */
  readonly historyLoaded = this.#historyLoaded.asReadonly();
  /** `true` when the latest history load failed (the last loaded list, if any, is kept). */
  readonly historyError = this.#historyError.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
    });
  }

  async refreshHistory(): Promise<void> {
    this.#loadingHistory.set(true);
    try {
      const history = await firstValueFrom(this.api.listRuns());
      if (!this.#destroyed) {
        this.#runs.set(history);
        this.#historyLoaded.set(true);
        this.#historyError.set(false);
      }
    } catch {
      // Keeps the last loaded list instead of replacing it with an empty one; the history panel
      // shows the failure (an error state with retry, or a note above the kept list).
      if (!this.#destroyed) {
        this.#historyError.set(true);
      }
    } finally {
      if (!this.#destroyed) {
        this.#loadingHistory.set(false);
      }
    }
  }
}
