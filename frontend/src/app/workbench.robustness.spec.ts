import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { isSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { AnnouncerStore } from './core/state/announcer.store';
import { RunStore } from './core/state/run.store';
import { WorkbenchStore } from './core/state/workbench.store';

/**
 * Robustness guards for the redesign (S3, S4): the store exposes read-only state, an in-flight
 * stream is aborted when the workbench is destroyed, and a catalog load failure can be retried.
 * Same harness as workbench.behavior.spec.ts: DOM-driven, `fetch` (SSE) and HttpClient mocked.
 */

const PIPELINES = [
  {
    id: 'code-dev-pipeline',
    displayName: 'Code → Tests → Review',
    description: 'Code -> Review',
    steps: [
      { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generate code' },
      { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
    ],
  },
];
const AGENTS = [
  { id: 'code-generator', displayName: 'Code generator', inputLabel: 'Specification' },
];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b', 'qwen2.5:7b'] };
const OLD_RUN = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Prior run',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 800,
  stepCount: 2,
  createdAt: '2026-01-10T12:00:00Z',
};
const NEW_RUN = {
  id: 'run-42',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Code → Tests → Review',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 2500,
  stepCount: 2,
  createdAt: '2026-01-11T12:00:00Z',
};
const PROMPT = 'Create an immutable Money record';
const CATALOG_ERROR =
  'Error: Could not connect to the API at /api. Verify that the Spring Boot backend is running on port 8080.';
const RETRY = 'Retry loading catalog';

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Workbench robustness', () => {
  let http: HttpTestingController;
  let server: SseServerStub;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;

  beforeEach(async () => {
    server = new SseServerStub();
    vi.stubGlobal('fetch', server.fetch);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await wait();
      fixture.detectChanges();
    }
  }

  /** Navigates within the app (S1: the history table lives on `/historial`, the workbench on `/`). */
  async function goTo(url: string): Promise<void> {
    await TestBed.inject(Router).navigateByUrl(url);
    await settle();
  }

  async function create(): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
  }

  async function flushCatalog(): Promise<void> {
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
  }

  async function failCatalog(): Promise<void> {
    http
      .expectOne('/api/pipelines')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
  }

  async function render(): Promise<void> {
    await create();
    await flushCatalog();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
  }

  const store = () => fixture.debugElement.injector.get(WorkbenchStore);
  const runStore = () => fixture.debugElement.injector.get(RunStore);
  const announcer = () => fixture.debugElement.injector.get(AnnouncerStore);

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  function byLabel<T extends HTMLElement>(label: string): T {
    const labelEl = Array.from(root.querySelectorAll('label')).find((l) => text(l) === label);
    const control = labelEl ? root.querySelector<T>(`#${labelEl.htmlFor}`) : null;
    if (!control) {
      throw new Error(`No control labelled "${label}"`);
    }
    return control;
  }

  const prompt = () => byLabel<HTMLTextAreaElement>('Specification for the pipeline');
  const alerts = () => Array.from(root.querySelectorAll('[role="alert"]')).map(text);

  function historyEntries(): HTMLAnchorElement[] {
    const panel = root.querySelector('[aria-label="Run history"]');
    // S2: the row headers are links to each run's page.
    return panel ? Array.from(panel.querySelectorAll<HTMLAnchorElement>('tbody th[scope="row"] a')) : [];
  }

  async function typePrompt(value: string): Promise<void> {
    const textarea = prompt();
    textarea.value = value;
    textarea.dispatchEvent(new Event('input'));
    await settle();
  }

  async function clickAndSettle(el: HTMLElement | null): Promise<void> {
    if (!el) {
      throw new Error('Element to click not found');
    }
    el.click();
    await settle();
  }

  // ---- S3: read-only store state ----

  it('exposes every store signal as read-only state', async () => {
    await render();
    const s = store();
    const signalKeys = Object.keys(s).filter((key) => isSignal((s as unknown as Record<string, unknown>)[key]));

    expect(signalKeys).toEqual(expect.arrayContaining(['mode', 'promptInput', 'selectedModel', 'errorMessage']));
    const writable = signalKeys.filter((key) => {
      const value = (s as unknown as Record<string, Record<string, unknown>>)[key];
      return typeof value['set'] === 'function' || typeof value['update'] === 'function';
    });
    expect(writable).toEqual([]);
  });

  it('keeps the prompt and the model picker driving the run request through store methods', async () => {
    await render();
    await typePrompt(PROMPT);
    const model = byLabel<HTMLSelectElement>('Model');
    model.value = 'qwen2.5:7b';
    model.dispatchEvent(new Event('change'));
    await settle();

    expect(store().promptInput()).toBe(PROMPT);
    expect(store().selectedModel()).toBe('qwen2.5:7b');

    await clickAndSettle(button('Run pipeline'));
    expect(JSON.parse(String(server.lastCall.init.body))).toEqual({ input: PROMPT, model: 'qwen2.5:7b' });
    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
  });

  // ---- S4a: abort on destroy ----

  it('aborts the in-flight stream when the workbench is destroyed and writes no state afterwards', async () => {
    const consoleError = vi.spyOn(console, 'error');
    await render();
    await typePrompt(PROMPT);
    await clickAndSettle(button('Run pipeline'));
    server.send('step_started', {
      stepIndex: 0,
      stepId: 'generate-code',
      displayName: 'Generate code',
      model: 'llama3.2:3b',
    });
    await settle();
    await wait(60);
    const signal = server.lastSignal;
    const s = store();
    const r = runStore();
    const a = announcer();
    expect(signal.aborted).toBe(false);
    const before = {
      isRunning: r.isRunning(),
      runStatus: r.runStatus(),
      steps: r.steps(),
      errorMessage: s.errorMessage(),
      announcement: a.announcement(),
    };
    expect(before.isRunning).toBe(true);

    fixture.destroy();
    await wait();
    await wait(60);

    expect(signal.aborted).toBe(true);
    expect({
      isRunning: r.isRunning(),
      runStatus: r.runStatus(),
      steps: r.steps(),
      errorMessage: s.errorMessage(),
      announcement: a.announcement(),
    }).toEqual(before);
    // No history refresh is requested after destroy (http.verify in afterEach also guards this).
    http.expectNone('/api/runs');
    expect(consoleError).not.toHaveBeenCalled();
  });

  // ---- S4b: catalog retry ----

  it('offers a retry when the catalog fails and clears the alert and enables Run on success', async () => {
    await create();
    await failCatalog();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(alerts()).toEqual([CATALOG_ERROR]);
    const retry = button(RETRY);
    expect(retry).not.toBeNull();
    expect(retry?.type).toBe('button');
    expect(retry?.disabled).toBe(false);
    expect(text(retry)).toBe('Retry');
    await typePrompt(PROMPT);
    expect(button('Run pipeline')?.disabled).toBe(true);

    // First retry fails again: the alert and the retry action stay.
    await clickAndSettle(retry);
    expect(button(RETRY)?.disabled).toBe(true);
    await failCatalog();
    expect(alerts()).toEqual([CATALOG_ERROR]);
    expect(button(RETRY)?.disabled).toBe(false);
    expect(button('Run pipeline')?.disabled).toBe(true);

    // Second retry succeeds: alert and retry disappear, the pipeline loads and Run is available.
    await clickAndSettle(button(RETRY));
    await flushCatalog();

    expect(alerts()).toEqual([]);
    expect(button(RETRY)).toBeNull();
    expect(byLabel<HTMLSelectElement>('Pipeline').options).toHaveLength(1);
    expect(prompt().value).toBe(PROMPT);
    expect(button('Run pipeline')?.disabled).toBe(false);
    expect(server.calls).toHaveLength(0);

    // A successful retry also refreshes the history (listed on /historial, S1).
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
    await goTo('/historial');
    expect(historyEntries()).toHaveLength(1);
  });

  it('loads the persisted history after a successful retry when catalog and runs failed at startup', async () => {
    await create();
    await failCatalog();
    http
      .expectOne('/api/runs')
      .flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();
    // The history and the catalog alert with its retry are on /historial (S1).
    await goTo('/historial');

    expect(alerts()).toEqual([CATALOG_ERROR]);
    expect(historyEntries()).toEqual([]);

    await clickAndSettle(button(RETRY));
    await flushCatalog();
    http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
    await settle();

    expect(alerts()).toEqual([]);
    expect(button(RETRY)).toBeNull();
    const entries = historyEntries();
    expect(entries).toHaveLength(2);
    expect(text(entries[0])).toContain('Code → Tests → Review');
    expect(text(entries[1])).toContain('qwen2.5:7b');
    expect(entries.every((a) => /^\/historial\/[^/]+$/.test(a.getAttribute('href') ?? ''))).toBe(true);
  });

  it('keeps the loaded history when a later history refresh fails', async () => {
    await render();
    await goTo('/historial');
    expect(historyEntries()).toHaveLength(1);

    await clickAndSettle(button('Refresh run history'));
    http
      .expectOne('/api/runs')
      .flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();

    expect(historyEntries()).toHaveLength(1);
    expect(button('Refresh run history')?.disabled).toBe(false);
  });
});
