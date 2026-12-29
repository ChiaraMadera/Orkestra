import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { CLOCK } from './core/utils/clock';

/**
 * Latency waterfall and secondary output panel (S1, S2, design 03; decluttered in S6): one row per
 * stage with its status in the accessible text (icon + word on screen only when running, failed or
 * cancelled), a bar on a shared time scale, a live bar with an "ahora" marker for the running
 * stage, a ghost bar for the median of previous COMPLETED runs of the same target, and the stage
 * output in the panel under the instrument (the history moved to /historial, history-page S1).
 */

const PIPELINES = [
  {
    id: 'code-dev-pipeline',
    displayName: 'Pipeline de Desarrollo',
    description: 'Código -> Review',
    steps: [
      { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' },
      { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
    ],
  },
];
const AGENTS = [
  { id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' },
];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };

function summary(id: string, pipelineId: string, steps: [string, string, string, number][] | undefined) {
  return {
    id,
    pipelineId,
    pipelineName: 'Pipeline de Desarrollo',
    model: 'llama3.2:3b',
    status: 'COMPLETED',
    totalDurationMs: 0,
    stepCount: steps?.length ?? 0,
    createdAt: '2026-01-10T12:00:00Z',
    steps: steps?.map(([stepId, agentId, status, durationMs], stepIndex) => ({
      stepIndex,
      stepId,
      agentId,
      displayName: stepId,
      status,
      durationMs,
    })),
  };
}

/** Previous runs: "Generar código" median 2000 ms (1000, 3000); "Code review" 500 ms (FAILED one ignored). */
const HISTORY = [
  summary('run-a', 'code-dev-pipeline', [
    ['generate-code', 'code-generator', 'COMPLETED', 1000],
    ['review-code', 'code-reviewer', 'COMPLETED', 500],
  ]),
  summary('run-b', 'code-dev-pipeline', [
    ['generate-code', 'code-generator', 'COMPLETED', 3000],
    ['review-code', 'code-reviewer', 'FAILED', 9000],
  ]),
  summary('run-c', 'agent:code-generator', [['code-generator', 'code-generator', 'COMPLETED', 800]]),
];

const SAVED_DETAIL = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Corrida anterior',
  originalInput: 'Implementa un CuitValidator',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 800,
  errorMessage: 'Ollama timeout',
  createdAt: '2026-01-10T12:00:00Z',
  steps: [
    {
      stepIndex: 0,
      stepId: 'generate-code',
      agentId: 'code-generator',
      displayName: 'Generar código',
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
const SAVED_SUMMARY = {
  ...summary('run-1', 'code-dev-pipeline', [
    ['generate-code', 'code-generator', 'COMPLETED', 500],
    ['review-code', 'code-reviewer', 'FAILED', 300],
  ]),
  pipelineName: 'Corrida anterior',
  status: 'FAILED',
};

const PROMPT = 'Crea un record Money inmutable';
const DURATION = /\d+(\.\d+)? (ms|s)\b/;

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));
/** Text a sighted user sees: without visually hidden parts. */
function visibleText(el: Element | null | undefined): string {
  if (!el) {
    return '';
  }
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('.visually-hidden').forEach((n) => n.remove());
  return text(clone);
}
/** Text assistive technology reads: without aria-hidden parts. */
function accessibleText(el: Element | null | undefined): string {
  if (!el) {
    return '';
  }
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
  return text(clone);
}
const occurrences = (haystack: string, needle: string) => haystack.split(needle).length - 1;
/** A copy of the element without the axis tick labels. */
function withoutTicks(el: Element): Element {
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('.wf-axis .tick').forEach((n) => n.remove());
  return clone;
}

describe('Workbench latency waterfall', () => {
  let http: HttpTestingController;
  let server: SseServerStub;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;
  let now: number;

  beforeEach(async () => {
    now = 10_000;
    server = new SseServerStub();
    vi.stubGlobal('fetch', server.fetch);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes), { provide: CLOCK, useValue: () => now }],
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

  async function render(runs: unknown[]): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush(runs);
    await settle();
  }

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  const waterfall = () => root.querySelector('main section[aria-labelledby="steps-heading"]')!;
  const rows = (label = 'Etapas del pipeline') =>
    Array.from(root.querySelectorAll<HTMLButtonElement>(`ol[aria-label="${label}"] > li > button`));
  const row = (name: string) => rows().find((r) => text(r).includes(name))!;
  /** Screen-reader text equivalent of the row's bar. */
  const barText = (r: Element) => text(r.querySelector('.wf-track .visually-hidden'));
  const alerts = () => Array.from(root.querySelectorAll('[role="alert"]')).map(text);

  function outputPanel(): HTMLElement | null {
    return root.querySelector<HTMLElement>('section[aria-labelledby="output-heading"]');
  }

  function output(name: string): string | null {
    const regions = Array.from(root.querySelectorAll('[role="region"]'));
    const region = regions.find((r) => {
      const labelId = r.getAttribute('aria-labelledby');
      return labelId && text(root.querySelector(`#${labelId}`)) === `Salida generada por ${name}`;
    });
    return region ? (region.textContent ?? '') : null;
  }

  async function startRun(): Promise<void> {
    const prompt = root.querySelector<HTMLTextAreaElement>('#prompt-input')!;
    prompt.value = PROMPT;
    prompt.dispatchEvent(new Event('input'));
    await settle();
    button('Ejecutar pipeline')!.click();
    await settle();
  }

  async function sendAndSettle(event: string, data: unknown): Promise<void> {
    server.send(event, data);
    await settle();
  }

  it('shows an empty state with pending rows and no invented numbers before the first run', async () => {
    await render([]);

    expect(text(root.querySelector('#steps-heading'))).toBe('Latencia por etapa');
    expect(rows().map((r) => r.type)).toEqual(['button', 'button']);
    expect(rows().map(text).map((t) => t.includes('Pendiente'))).toEqual([true, true]);
    // S6: a pending stage shows no status icon or word on screen; the status stays in the accessible text.
    expect(rows().every((r) => r.querySelector('svg') === null)).toBe(true);
    expect(rows().every((r) => text(r.querySelector('.wf-value .visually-hidden')) === 'Pendiente')).toBe(true);
    expect(text(waterfall())).toContain('Todavía no hay latencias');
    expect(text(waterfall())).toContain('Sin corridas anteriores para comparar');
    expect(rows().map(barText)).toEqual(['Sin duración; sin mediana previa', 'Sin duración; sin mediana previa']);
    expect(rows().some((r) => DURATION.test(text(r)))).toBe(false);
    expect(waterfall().querySelectorAll('.bar').length).toBe(0);
    expect(text(waterfall())).not.toContain('ahora');
  });

  it('draws median ghost bars from the COMPLETED steps of previous runs of the same pipeline', async () => {
    await render(HISTORY);

    expect(text(waterfall())).not.toContain('Todavía no hay latencias');
    expect(text(waterfall())).not.toContain('Sin corridas anteriores');
    // S6: no "eje 0–…" caption; the scale still ends at the projected end (2.5 s) on the axis.
    expect(text(waterfall())).not.toContain('eje');
    expect(text(waterfall().querySelector('.wf-axis .tick.last'))).toBe('2.5 s');
    expect(row('Generar código').querySelectorAll('.bar-ghost').length).toBe(1);
    expect(row('Code review').querySelectorAll('.bar-ghost').length).toBe(1);
    expect(text(row('Generar código'))).toContain('mediana 2.0 s');
    expect(text(row('Code review'))).toContain('mediana 500 ms');
    expect(barText(row('Generar código'))).toBe(
      'Prevista desde 0 ms hasta 2.0 s; mediana 2.0 s de 2 corridas anteriores',
    );
    expect(barText(row('Code review'))).toBe(
      'Prevista desde 2.0 s hasta 2.5 s; mediana 500 ms de 1 corrida anterior',
    );
    expect(waterfall().querySelectorAll('.bar-measured, .bar-live').length).toBe(0);
  });

  it('grows a live bar with an "ahora" marker for the running stage and settles it on completion', async () => {
    await render(HISTORY);
    await startRun();
    await sendAndSettle('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });

    now = 11_500;
    await wait(300);
    fixture.detectChanges();

    const running = row('Generar código');
    expect(text(running)).toContain('En curso');
    expect(running.querySelectorAll('.bar-live').length).toBe(1);
    expect(running.querySelectorAll('.bar-ghost').length).toBe(1);
    expect(text(running)).toContain('1.5 s');
    expect(barText(running)).toBe('Desde 0 ms, en curso hace 1.5 s; mediana 2.0 s de 2 corridas anteriores');
    // Follow-up to S6: the elapsed time shows once, in the value column; the marker keeps only the word.
    expect(text(waterfall().querySelector('.now-label'))).toBe('ahora');
    // The word is a visual cue for the moving line; assistive technology gets the time from the bar text.
    expect(waterfall().querySelector('.now-label')!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(text(running.querySelector('.wf-status'))).toBe('En curso');
    expect(waterfall().querySelectorAll('.now-line').length).toBe(2);
    // The elapsed value shows once (the axis tick labels are the scale, not the elapsed time:
    // at one decimal the "1.5 s" tick coincides with it, so they are left out of the count).
    expect(occurrences(visibleText(withoutTicks(waterfall())), '1.5 s')).toBe(1);
    expect(text(running.querySelector('.wf-ms'))).toBe('1.5 s');
    expect(running.querySelector('.wf-ms')?.classList.contains('tabular')).toBe(true);
    // Read once by assistive technology, through the bar's text equivalent.
    expect(occurrences(accessibleText(running), '1.5 s')).toBe(1);
    expect(text(row('Code review'))).toContain('Pendiente');

    await sendAndSettle('step_completed', {
      stepIndex: 0,
      result: {
        stepId: 'generate-code',
        agentId: 'code-generator',
        displayName: 'Generar código',
        model: 'llama3.2:3b',
        output: 'record Money() {}',
        durationMs: 1200,
        status: 'COMPLETED',
        errorMessage: null,
      },
    });
    const done = row('Generar código');
    expect(text(done)).toContain('Completado');
    expect(text(done)).toContain('1.2 s');
    expect(done.querySelectorAll('.bar-live').length).toBe(0);
    expect(done.querySelectorAll('.bar-measured').length).toBe(1);
    expect(barText(done)).toBe('De 0 ms a 1.2 s; mediana 2.0 s de 2 corridas anteriores');
    expect(waterfall().querySelector('.now-label')).toBeNull();

    server.close();
    await settle();
    http.expectOne('/api/runs').flush(HISTORY);
    await settle();
    // Once the run has ended, a stage that never ran is not projected.
    expect(barText(row('Code review'))).toBe('No ejecutada; mediana 500 ms de 1 corrida anterior');
    expect(row('Code review').querySelectorAll('.bar-ghost').length).toBe(0);
  });

  it('shows a saved run in the waterfall and selects a stage to show its output in the bottom panel', async () => {
    await render([SAVED_SUMMARY, ...HISTORY]);
    // Saved runs are opened from the history page (S1) and show in the workbench.
    await goTo('/historial');
    const entry = root.querySelector<HTMLButtonElement>('[aria-label="Historial de ejecuciones"] tbody th[scope="row"] button')!;
    entry.click();
    await settle();
    http.expectOne('/api/runs/run-1').flush(SAVED_DETAIL);
    await settle();

    // The saved run is excluded from its own median.
    expect(barText(row('Generar código'))).toBe('De 0 ms a 500 ms; mediana 2.0 s de 2 corridas anteriores');
    expect(barText(row('Code review'))).toBe('De 500 ms a 800 ms; mediana 500 ms de 1 corrida anterior');
    expect(text(row('Code review'))).toContain('Error');
    expect(waterfall().querySelectorAll('.bar-measured').length).toBe(2);

    const panel = outputPanel()!;
    const main = root.querySelector('main')!;
    expect(main.contains(panel)).toBe(false);
    // S1: the output panel follows the instrument; the history is no longer next to it.
    expect(main.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(root.querySelector('[aria-label="Historial de ejecuciones"]')).toBeNull();
    expect(text(root.querySelector('#output-heading'))).toBe('Salida · Generar código');
    expect(output('Generar código')).toBe('class CuitValidator {}');

    const review = row('Code review');
    review.focus();
    expect(document.activeElement).toBe(review);
    review.click();
    await settle();
    expect(row('Code review').getAttribute('aria-current')).toBe('step');
    expect(row('Generar código').getAttribute('aria-current')).toBeNull();
    expect(text(root.querySelector('#output-heading'))).toBe('Salida · Code review');
    expect(output('Generar código')).toBeNull();
    expect(alerts()).toEqual(['Ollama timeout']);
    expect(panel.contains(root.querySelector('[role="alert"]'))).toBe(true);

    button('Ver las 2 etapas')!.click();
    await settle();
    expect(panel.contains(button('Ver etapa activa'))).toBe(true);
    expect(text(root.querySelector('#output-heading'))).toBe('Salida · 2 etapas');
    expect(output('Generar código')).toBe('class CuitValidator {}');
  });

  it('shows a single row for the agent with medians from that agent only', async () => {
    await render(HISTORY);
    button('Agente')!.click();
    await settle();

    const agentRows = rows('Etapa del agente');
    expect(agentRows).toHaveLength(1);
    expect(text(agentRows[0])).toContain('Generador de código');
    expect(text(agentRows[0])).toContain('Pendiente');
    expect(barText(agentRows[0])).toBe('Prevista desde 0 ms hasta 800 ms; mediana 800 ms de 1 corrida anterior');
  });
});
