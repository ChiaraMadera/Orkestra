import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { AgentDto, PipelineDto } from '../models/api.models';
import { ApiService } from '../services/api.service';

const CATALOG_ERROR =
  'Could not connect to the API at /api. Verify that the Spring Boot backend is running on port 8080.';

/**
 * Server catalog: the agents, pipelines and models the backend offers (`GET /api/agents`,
 * `/api/pipelines`, `/api/models`) with its loading and error flags. State is private and
 * writable only here; views read the public read-only signals and call {@link load}. The user's
 * selection from the catalog lives in the workbench store. Once the store is destroyed, an
 * in-flight load writes nothing.
 */
@Injectable({ providedIn: 'root' })
export class CatalogStore {
  private readonly api = inject(ApiService);

  readonly #agents = signal<AgentDto[]>([]);
  readonly #pipelines = signal<PipelineDto[]>([]);
  readonly #models = signal<string[]>([]);
  readonly #defaultModel = signal<string>('');
  readonly #catalogError = signal<string | null>(null);
  readonly #loadingCatalog = signal<boolean>(false);
  #destroyed = false;

  readonly agents = this.#agents.asReadonly();
  readonly pipelines = this.#pipelines.asReadonly();
  readonly models = this.#models.asReadonly();
  readonly defaultModel = this.#defaultModel.asReadonly();
  /** Message of the latest failed load; `null` after a successful one. */
  readonly catalogError = this.#catalogError.asReadonly();
  readonly catalogFailed = computed(() => this.#catalogError() !== null);
  readonly loadingCatalog = this.#loadingCatalog.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.#destroyed = true;
    });
  }

  /** Loads the catalog; resolves `true` only when it was applied (not failed, not destroyed). */
  async load(): Promise<boolean> {
    this.#loadingCatalog.set(true);
    try {
      const [pipelines, agents, modelsResp] = await Promise.all([
        firstValueFrom(this.api.listPipelines()),
        firstValueFrom(this.api.listAgents()),
        firstValueFrom(this.api.listModels()),
      ]);
      if (this.#destroyed) {
        return false;
      }

      this.#catalogError.set(null);
      this.#pipelines.set(pipelines);
      this.#agents.set(agents);
      this.#defaultModel.set(modelsResp.defaultModel);

      const availableModels =
        modelsResp.models.length > 0
          ? modelsResp.models
          : modelsResp.defaultModel
            ? [modelsResp.defaultModel]
            : [];
      this.#models.set(availableModels);
      return true;
    } catch {
      if (!this.#destroyed) {
        this.#catalogError.set(CATALOG_ERROR);
      }
      return false;
    } finally {
      if (!this.#destroyed) {
        this.#loadingCatalog.set(false);
      }
    }
  }
}
