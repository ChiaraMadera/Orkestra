import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../../../testing/sse-server-stub';
import { StepViewState } from '../models/api.models';
import { AnnouncerStore } from './announcer.store';
import { RunStore } from './run.store';

function pending(stepId: string): StepViewState {
  return {
    stepId,
    agentId: stepId,
    displayName: stepId,
    model: 'm',
    output: '',
    durationMs: null,
    status: 'PENDING',
    errorMessage: null,
  };
}

const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('RunStore', () => {
  let store: RunStore;
  let announcer: AnnouncerStore;
  let http: HttpTestingController;
  let server: SseServerStub;

  beforeEach(() => {
    server = new SseServerStub();
    vi.stubGlobal('fetch', server.fetch);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), RunStore, AnnouncerStore],
    });
    store = TestBed.inject(RunStore);
    announcer = TestBed.inject(AnnouncerStore);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.unstubAllGlobals();
  });

  it('starts idle with no stages', () => {
    expect(store.isRunning()).toBe(false);
    expect(store.steps()).toEqual([]);
    expect(store.runStatus()).toBeNull();
    expect(store.errorMessage()).toBeNull();
    expect(store.outputVisible()).toBe(false);
  });

  it('shows the pending stages after a reset, and the picked stage', () => {
    store.reset([pending('a'), pending('b')]);
    expect(store.steps().map((s) => s.stepId)).toEqual(['a', 'b']);
    expect(store.completedStepsCount()).toBe(0);
    expect(store.outputVisible()).toBe(false);

    store.selectStep(1);
    expect(store.activeStepIndex()).toBe(1);
    expect(store.outputVisible()).toBe(true);
    expect(store.visibleSteps().map((v) => v.index)).toEqual([1]);

    store.toggleAllSteps();
    expect(store.visibleSteps().map((v) => v.index)).toEqual([0, 1]);
  });

  it('streams a happy run to completion, announces it and shows the saved notice', async () => {
    const run = store.execute({
      url: '/api/pipelines/p/stream',
      body: { input: 'hello', model: null },
      steps: [pending('a')],
    });
    expect(store.isRunning()).toBe(true);
    await wait();

    server.send('step_started', { stepIndex: 0, stepId: 'a', displayName: 'a', model: 'm2' });
    server.send('step_chunk', { stepIndex: 0, chunk: 'out' });
    server.send('step_completed', {
      stepIndex: 0,
      result: { stepId: 'a', displayName: 'a', output: 'out', durationMs: 5, status: 'COMPLETED', errorMessage: null },
    });
    server.send('pipeline_completed', { result: { status: 'COMPLETED', totalDurationMs: 2500, errorMessage: null } });
    server.send('run_saved', { runId: 'run-1' });
    server.close();
    await vi.waitFor(() => http.expectOne('/api/runs').flush([]));
    await run;

    expect(JSON.parse(String(server.lastCall.init.body))).toEqual({ input: 'hello', model: null });
    expect(store.isRunning()).toBe(false);
    expect(store.runStatus()).toBe('COMPLETED');
    expect(store.totalDurationMs()).toBe(2500);
    expect(store.steps()[0]).toMatchObject({ status: 'COMPLETED', output: 'out', model: 'm2', durationMs: 5 });
    expect(store.completedStepsCount()).toBe(1);
    expect(store.activeRunId()).toBe('run-1');
    expect(store.savedNotice()).toBe(true);
    expect(store.errorMessage()).toBeNull();

    await wait(60);
    expect(announcer.announcement()).toBe('Run completed in 2.5 s. Saved to history.');

    store.dismissSavedNotice();
    expect(store.savedNotice()).toBe(false);
  });

  it('marks the running stage cancelled when the run is cancelled', async () => {
    const run = store.execute({ url: '/api/agents/a/stream', body: { input: 'x', model: 'm' }, steps: [pending('a')] });
    await wait();
    server.send('step_started', { stepIndex: 0, stepId: 'a', displayName: 'a', model: 'm' });
    await wait();

    store.cancel();
    await vi.waitFor(() => http.expectOne('/api/runs').flush([]));
    await run;

    expect(store.isRunning()).toBe(false);
    expect(store.runStatus()).toBe('CANCELLED');
    expect(store.steps()[0].status).toBe('CANCELLED');
    expect(store.savedNotice()).toBe(false);
  });
});
