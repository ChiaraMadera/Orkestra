import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * Instrument-console shell (S1, design 03): the specification column precedes the run instrument
 * (the history is on its own page, history-page S1), presets are a labelled list, the final run summary is a labelled description
 * list, and the top bar explains that selectors are locked while a run is in progress.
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
const OLD_RUN_DETAIL = {
  ...OLD_RUN,
  originalInput: 'Implement a CuitValidator',
  errorMessage: 'Ollama timeout',
  steps: [
    {
      stepIndex: 0,
      stepId: 'generate-code',
      agentId: 'code-generator',
      displayName: 'Generate code',
      model: 'qwen2.5:7b',
      output: 'class CuitValidator {}',
      durationMs: 500,
      status: 'COMPLETED',
      errorMessage: null,
    },
    {
      stepIndex: 1,
      stepId: 'review-code',
      agentId: 'code-reviewer',
      displayName: 'Code review',
      model: 'qwen2.5:7b',
      output: '',
      durationMs: 300,
      status: 'FAILED',
      errorMessage: 'Ollama timeout',
    },
  ],
};
const LOCK_NOTE = 'Selectors locked while running';

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Workbench instrument console', () => {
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

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
  }

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  /** Text of the element(s) referenced by `aria-labelledby`. */
  function labelledByText(el: Element | null): string {
    const ids = (el?.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    return ids.map((id) => text(root.querySelector(`#${id}`))).join(' ');
  }

  const follows = (a: Element, b: Element) =>
    (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  const prompt = () => root.querySelector<HTMLTextAreaElement>('#prompt-input')!;

  it('orders the prompt before the run in one column, with the history on its own page', async () => {
    await render();

    const main = root.querySelector('main')!;
    const form = main.querySelector('form')!;
    expect(form.getAttribute('aria-label')).toBe('Specification');
    expect(form.contains(prompt())).toBe(true);
    expect(main.querySelector('h1')?.id).toBe('workbench-heading');
    expect(follows(form, main.querySelector('ol[aria-label="Pipeline stages"]')!)).toBe(true);
    // S1: the history is no longer part of the workbench; it is the main content of /historial.
    expect(root.querySelector('[aria-label="Run history"]')).toBeNull();
    await goTo('/historial');
    expect(root.querySelector('main')!.contains(root.querySelector('[aria-label="Run history"]'))).toBe(true);
    expect(root.querySelector('form')).toBeNull();
  });

  it('lists the quick examples under an "Examples" heading and loads one into the prompt', async () => {
    await render();

    const list = Array.from(root.querySelectorAll('ul')).find((ul) => labelledByText(ul) === 'Examples');
    expect(list).toBeTruthy();
    const items = Array.from(list!.querySelectorAll<HTMLButtonElement>('li > button'));
    expect(items.map(text)).toEqual(['Immutable Money class', 'CUIT validator', 'In-memory RateLimiter']);
    expect(items.every((b) => b.type === 'button')).toBe(true);

    items[1].click();
    await settle();
    expect(prompt().value).toContain('CuitValidator');
    expect(server.calls).toHaveLength(0);
  });

  it('shows the final run summary as labelled status and total values', async () => {
    await render();
    expect(root.querySelector('.run-summary')).toBeNull();

    // Saved runs are opened from the history page (S1) on their own page (S2).
    await goTo('/historial');
    const entry = root.querySelector<HTMLAnchorElement>('[aria-label="Run history"] tbody th[scope="row"] a')!;
    entry.click();
    await settle();
    http.expectOne('/api/runs/run-1').flush(OLD_RUN_DETAIL);
    await settle();

    const summary = root.querySelector('dl.run-summary');
    expect(summary).toBeTruthy();
    const terms = Array.from(summary!.querySelectorAll('dt')).map(text);
    const values = Array.from(summary!.querySelectorAll('dd')).map(text);
    // S2: the saved run's page adds its model and date to the status and total.
    expect(terms).toEqual(['Status', 'Total', 'Model', 'Date']);
    expect(values.slice(0, 3)).toEqual(['Error', '800 ms', OLD_RUN_DETAIL.model]);
    expect(summary!.querySelectorAll('dd')[3].querySelector('time')?.getAttribute('datetime')).toBe(OLD_RUN_DETAIL.createdAt);
    // The workbench's own summary stays empty: viewing a saved run does not load it there.
    await goTo('/');
    expect(root.querySelector('.run-summary')).toBeNull();
  });

  it('locks the selectors with the reason in a title, only while a run is in progress', async () => {
    await render();
    const locked = () => [
      ...Array.from(root.querySelectorAll<HTMLElement>('form [role="group"] button')),
      root.querySelector<HTMLElement>('#model-select')!,
      root.querySelector<HTMLElement>('#target-select')!,
      prompt(),
    ];
    expect(locked().every((el) => el.getAttribute('title') === null)).toBe(true);
    expect(text(root)).not.toContain(LOCK_NOTE);

    prompt().value = 'Create an immutable Money record';
    prompt().dispatchEvent(new Event('input'));
    await settle();
    button('Run pipeline')!.click();
    await settle();
    expect(locked().every((el) => el.getAttribute('title') === 'Locked while running')).toBe(true);
    // The reason is no longer visible copy.
    expect(text(root)).not.toContain(LOCK_NOTE);
    expect(root.querySelectorAll('[aria-live]').length).toBe(1);

    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
    expect(locked().every((el) => el.getAttribute('title') === null)).toBe(true);
  });
});
