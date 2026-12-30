import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CatalogStore } from './catalog.store';

describe('CatalogStore', () => {
  let store: CatalogStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(CatalogStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts empty and idle', () => {
    expect(store.agents()).toEqual([]);
    expect(store.pipelines()).toEqual([]);
    expect(store.models()).toEqual([]);
    expect(store.defaultModel()).toBe('');
    expect(store.catalogError()).toBeNull();
    expect(store.catalogFailed()).toBe(false);
    expect(store.loadingCatalog()).toBe(false);
  });

  it('fills agents, pipelines, models and the default model after a successful load', async () => {
    const load = store.load();
    expect(store.loadingCatalog()).toBe(true);
    http.expectOne('/api/pipelines').flush([{ id: 'p1', name: 'P1', description: '', steps: [] }]);
    http.expectOne('/api/agents').flush([{ id: 'a1', displayName: 'A1', inputLabel: 'In' }]);
    http.expectOne('/api/models').flush({ defaultModel: 'm1', models: ['m1', 'm2'] });

    expect(await load).toBe(true);
    expect(store.pipelines().map((p) => p.id)).toEqual(['p1']);
    expect(store.agents().map((a) => a.id)).toEqual(['a1']);
    expect(store.models()).toEqual(['m1', 'm2']);
    expect(store.defaultModel()).toBe('m1');
    expect(store.catalogFailed()).toBe(false);
    expect(store.loadingCatalog()).toBe(false);
  });

  it('falls back to the default model when the list of models is empty', async () => {
    const load = store.load();
    http.expectOne('/api/pipelines').flush([]);
    http.expectOne('/api/agents').flush([]);
    http.expectOne('/api/models').flush({ defaultModel: 'm1', models: [] });
    await load;

    expect(store.models()).toEqual(['m1']);
  });

  it('sets the error and catalogFailed when a load fails, and clears them on a later success', async () => {
    const failed = store.load();
    http.expectOne('/api/pipelines').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
    http.expectOne('/api/agents').flush([]);
    http.expectOne('/api/models').flush({ defaultModel: '', models: [] });

    expect(await failed).toBe(false);
    expect(store.catalogError()).toContain('Could not connect to the API at /api');
    expect(store.catalogFailed()).toBe(true);
    expect(store.loadingCatalog()).toBe(false);

    const retry = store.load();
    http.expectOne('/api/pipelines').flush([]);
    http.expectOne('/api/agents').flush([]);
    http.expectOne('/api/models').flush({ defaultModel: '', models: [] });
    expect(await retry).toBe(true);
    expect(store.catalogFailed()).toBe(false);
  });
});
