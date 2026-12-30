import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { RunSummaryDto } from '../models/api.models';
import { HistoryStore } from './history.store';

function run(id: string): RunSummaryDto {
  return {
    id,
    pipelineId: 'dev',
    pipelineName: 'Dev',
    model: 'm',
    status: 'COMPLETED',
    totalDurationMs: 1000,
    stepCount: 1,
    createdAt: '2026-01-01T00:00:00Z',
  };
}

describe('HistoryStore', () => {
  let store: HistoryStore;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    store = TestBed.inject(HistoryStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('starts empty and idle', () => {
    expect(store.runs()).toEqual([]);
    expect(store.loadingHistory()).toBe(false);
    expect(store.historyLoaded()).toBe(false);
    expect(store.historyError()).toBe(false);
  });

  it('sets the runs and flags after a successful refresh', async () => {
    const refresh = store.refreshHistory();
    expect(store.loadingHistory()).toBe(true);
    http.expectOne('/api/runs').flush([run('a'), run('b')]);
    await refresh;

    expect(store.runs().map((r) => r.id)).toEqual(['a', 'b']);
    expect(store.loadingHistory()).toBe(false);
    expect(store.historyLoaded()).toBe(true);
    expect(store.historyError()).toBe(false);
  });

  it('sets historyError and keeps the previous runs when a refresh fails', async () => {
    const first = store.refreshHistory();
    http.expectOne('/api/runs').flush([run('a')]);
    await first;

    const second = store.refreshHistory();
    http.expectOne('/api/runs').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
    await second;

    expect(store.runs().map((r) => r.id)).toEqual(['a']);
    expect(store.historyError()).toBe(true);
    expect(store.historyLoaded()).toBe(true);
    expect(store.loadingHistory()).toBe(false);
  });
});
