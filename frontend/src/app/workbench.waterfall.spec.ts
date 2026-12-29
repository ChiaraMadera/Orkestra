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
 * Latency bars of the Workbench column (S1, S2, design 03; decluttered in S6; reworked in S10, T10a):
 * one section per stage with its status in the accessible text and a quiet word, a bar on one shared
 * time axis, a live bar for the running stage, an outlined bar at the predicted position of a pending
 * stage (medians of previous COMPLETED runs of the same target), and the saved run's own waterfall and
 * output panel on `/historial/:id`, which keep their structure.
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

  /** The saved run page's waterfall (`/historial/:id`). */
  const waterfall = () => root.querySelector('main section[aria-labelledby="steps-heading"]')!;
  /** The workbench column (S10): its run section and one `li.stage` per stage. */
  const column = () => root.querySelector('main section.run-column')!;
  const sections = (label = 'Etapas del pipeline') =>
    Array.from(root.querySelectorAll<HTMLElement>(`main ol[aria-label="${label}"] > li.stage`));
  const section = (name: string) => sections().find((r) => text(r.querySelector('h3')).includes(name))!;
  const sectionBarText = (r: Element) => text(r.querySelector('.tbar .visually-hidden'));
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

    expect(text(column().querySelector('.run-title'))).toBe('Etapas del pipeline');
    // S10: a waiting stage is a plain row (nothing to disclose) with a quiet word and a decorative glyph.
    expect(sections().map((r) => r.querySelector('h3 button'))).toEqual([null, null]);
    expect(sections().map((r) => text(r.querySelector('.st-word')))).toEqual(['en espera', 'en espera']);
    expect(sections().every((r) => r.querySelector('.sg')!.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(text(column())).toContain('Sin corridas anteriores para comparar');
    expect(sections().map(sectionBarText)).toEqual(['Sin duración; sin mediana previa', 'Sin duración; sin mediana previa']);
    expect(sections().some((r) => DURATION.test(text(r)))).toBe(false);
    expect(column().querySelectorAll('.seg').length).toBe(0);
    expect(column().querySelectorAll('.axis').length).toBe(0);
    expect(text(column())).not.toContain('ahora');
  });

  it('draws outlined bars at the predicted position of pending stages, from the COMPLETED steps of previous runs of the same pipeline', async () => {
    await render(HISTORY);

    expect(text(column())).not.toContain('Sin corridas anteriores');
    // S6: no "eje 0–…" caption; the scale still ends at the projected end (2.5 s) on the axis.
    expect(text(column())).not.toMatch(/eje 0/);
    expect(text(column().querySelector('.axis span:last-child'))).toBe('2.5 s');
    expect(section('Generar código').querySelectorAll('.seg.ghost').length).toBe(1);
    expect(section('Code review').querySelectorAll('.seg.ghost').length).toBe(1);
    expect(section('Generar código').querySelector('.tbar')!.getAttribute('title')).toBe('mediana 2.0 s de 2 corridas anteriores');
    expect(section('Code review').querySelector('.tbar')!.getAttribute('title')).toBe('mediana 500 ms de 1 corrida anterior');
    expect(sectionBarText(section('Generar código'))).toBe(
      'Prevista desde 0 ms hasta 2.0 s; mediana 2.0 s de 2 corridas anteriores',
    );
    expect(sectionBarText(section('Code review'))).toBe(
      'Prevista desde 2.0 s hasta 2.5 s; mediana 500 ms de 1 corrida anterior',
    );
    expect(column().querySelectorAll('.seg:not(.ghost)').length).toBe(0);
  });

  it('grows a live bar for the running stage and settles it on completion', async () => {
    await render(HISTORY);
    await startRun();
    await sendAndSettle('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });

    now = 11_500;
    await wait(300);
    fixture.detectChanges();

    const running = section('Generar código');
    expect(text(running.querySelector('.st-word'))).toBe('ejecutando');
    expect(running.querySelectorAll('.seg.live').length).toBe(1);
    // The moving marker is the amber head at the end of the live bar; the stage no longer carries its own ghost.
    expect(running.querySelectorAll('.head').length).toBe(1);
    expect(running.querySelectorAll('.seg.ghost').length).toBe(0);
    expect(text(running.querySelector('.st-time'))).toBe('1.5 s');
    expect(sectionBarText(running)).toBe('Desde 0 ms, en curso hace 1.5 s; mediana 2.0 s de 2 corridas anteriores');
    // The elapsed time shows in the row and, as the run's total, in the run line.
    expect(text(column().querySelector('.run-time'))).toBe('1.5 s');
    // Read once by assistive technology, through the bar's text equivalent (the row's value is aria-hidden while live).
    expect(running.querySelector('.st-time')!.getAttribute('aria-hidden')).toBe('true');
    expect(occurrences(accessibleText(running), '1.5 s')).toBe(1);
    expect(text(section('Code review').querySelector('.st-word'))).toBe('en espera');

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
    const done = section('Generar código');
    expect(text(done.querySelector('.st-word'))).toBe('completada');
    expect(text(done.querySelector('.st-time'))).toBe('1.2 s');
    expect(done.querySelectorAll('.seg.live').length).toBe(0);
    expect(done.querySelectorAll('.head').length).toBe(0);
    expect(done.querySelectorAll('.seg:not(.ghost)').length).toBe(1);
    expect(sectionBarText(done)).toBe('De 0 ms a 1.2 s; mediana 2.0 s de 2 corridas anteriores');

    server.close();
    await settle();
    http.expectOne('/api/runs').flush(HISTORY);
    await settle();
    // Once the run has ended, a stage that never ran is not projected.
    expect(sectionBarText(section('Code review'))).toBe('No ejecutada; mediana 500 ms de 1 corrida anterior');
    expect(section('Code review').querySelectorAll('.seg.ghost').length).toBe(0);
  });

  it('shows a saved run in the waterfall and selects a stage to show its output in the bottom panel', async () => {
    await render([SAVED_SUMMARY, ...HISTORY]);
    // Saved runs are opened from the history page (S1) on their own page (S2).
    await goTo('/historial');
    const entry = root.querySelector<HTMLAnchorElement>('[aria-label="Historial de ejecuciones"] tbody th[scope="row"] a')!;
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
    // S2: on the run's page the output panel follows the waterfall; the history is not next to it.
    expect(waterfall().compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(waterfall().contains(panel)).toBe(false);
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

  it('shows a single section for the agent with medians from that agent only', async () => {
    await render(HISTORY);
    button('Agente')!.click();
    await settle();

    const agentRows = sections('Etapa del agente');
    expect(agentRows).toHaveLength(1);
    expect(text(agentRows[0].querySelector('h3'))).toContain('Generador de código');
    expect(text(agentRows[0].querySelector('.st-word'))).toBe('en espera');
    expect(sectionBarText(agentRows[0])).toBe('Prevista desde 0 ms hasta 800 ms; mediana 800 ms de 1 corrida anterior');
  });
});
