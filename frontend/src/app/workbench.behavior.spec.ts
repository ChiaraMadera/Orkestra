import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * Behavior tests for the critical workbench flows (S2): streaming, mid-run cancel,
 * history persistence and error states. They drive the rendered DOM only, with
 * `fetch` (SSE) and HttpClient mocked, so they survive a component split.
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
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b', 'qwen2.5:7b'] };

const OLD_RUN = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Corrida anterior',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 800,
  stepCount: 2,
  createdAt: '2026-01-10T12:00:00Z',
};
const NEW_RUN = {
  id: 'run-42',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 2500,
  stepCount: 2,
  createdAt: '2026-01-11T12:00:00Z',
};

const PROMPT = 'Crea un record Money inmutable';

function stepResult(
  index: number,
  overrides: Partial<{ output: string; durationMs: number; status: string; errorMessage: string | null }> = {},
) {
  const step = PIPELINES[0].steps[index];
  return {
    stepId: step.stepId,
    agentId: step.agentId,
    displayName: step.displayName,
    model: 'llama3.2:3b',
    output: '',
    durationMs: 1200,
    status: 'COMPLETED',
    errorMessage: null,
    ...overrides,
  };
}

function pipelineResult(
  overrides: Partial<{ totalDurationMs: number; status: string; errorMessage: string | null }> = {},
) {
  return {
    pipelineId: 'code-dev-pipeline',
    pipelineName: 'Pipeline de Desarrollo',
    originalInput: PROMPT,
    model: 'llama3.2:3b',
    steps: [],
    totalDurationMs: 2500,
    status: 'COMPLETED',
    errorMessage: null,
    ...overrides,
  };
}

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Workbench behavior', () => {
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

  // ---- rendering & interaction helpers (DOM only) ----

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

  async function render(initialRuns: unknown[] = [OLD_RUN]): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush(initialRuns);
    await settle();
  }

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

  const prompt = () => byLabel<HTMLTextAreaElement>('Especificación para el pipeline');
  const alerts = () => Array.from(root.querySelectorAll('[role="alert"]')).map(text);
  const announcement = () => text(root.querySelector('[aria-live="polite"]'));

  /** Workbench column (S10): one section per stage, a disclosure row plus its output. */
  function stages(): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>('main ol[aria-label="Etapas del pipeline"] > li.stage'));
  }

  function stage(name: string): HTMLElement {
    const node = stages().find((s) => text(s.querySelector('h3')).includes(name));
    if (!node) {
      throw new Error(`No stage "${name}"`);
    }
    return node;
  }

  const toggle = (name: string) => stage(name).querySelector<HTMLButtonElement>('h3 button')!;

  /** Saved run page (`/historial/:id`): the waterfall rows, which keep the old structure. */
  function detailStage(name: string): HTMLButtonElement {
    const rows = Array.from(root.querySelectorAll<HTMLButtonElement>('ol[aria-label="Etapas del pipeline"] button'));
    const node = rows.find((b) => text(b).includes(name));
    if (!node) {
      throw new Error(`No stage "${name}"`);
    }
    return node;
  }

  /** Text of the output region labelled "Salida generada por <name>", or null when not rendered. */
  function output(name: string): string | null {
    const regions = Array.from(root.querySelectorAll('[role="region"]'));
    const region = regions.find((r) => {
      const labelId = r.getAttribute('aria-labelledby');
      return labelId && text(root.querySelector(`#${labelId}`)) === `Salida generada por ${name}`;
    });
    return region ? (region.textContent ?? '') : null;
  }

  /** The run line of the column: "Ejecutando …", "Completada en …", "Error en …", "Cancelada". */
  const runLine = () => text(root.querySelector('main .run-title'));
  /** The summary of the saved run page. */
  const runSummary = () => text(root.querySelector('.run-summary'));

  /** S2: each history row header is a link to the run's own page. */
  function historyEntries(): HTMLAnchorElement[] {
    const panel = root.querySelector('[aria-label="Historial de ejecuciones"]');
    return panel ? Array.from(panel.querySelectorAll<HTMLAnchorElement>('tbody th[scope="row"] a')) : [];
  }

  /** The entry opens its run's detail page. */
  const linksToDetail = (a: HTMLAnchorElement) => /^\/historial\/[^/]+$/.test(a.getAttribute('href') ?? '');

  function link(name: string): HTMLAnchorElement | null {
    return Array.from(root.querySelectorAll<HTMLAnchorElement>('a')).find((a) => text(a) === name) ?? null;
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

  async function startRun(): Promise<void> {
    await typePrompt(PROMPT);
    await clickAndSettle(button('Ejecutar pipeline'));
  }

  async function sendAndSettle(event: string, data: unknown): Promise<void> {
    server.send(event, data);
    await settle();
  }

  /** The history entries live on `/historial` (S1): read them there, then come back to the workbench. */
  async function onHistoryPage(check: () => void): Promise<void> {
    await goTo('/historial');
    expect(historyEntries().length).toBeGreaterThan(0);
    check();
    await goTo('/');
  }

  async function expectControlsEnabled(): Promise<void> {
    expect(button('Cancelar')).toBeNull();
    expect(button('Ejecutar pipeline')?.disabled).toBe(false);
    expect(prompt().disabled).toBe(false);
    expect(byLabel<HTMLSelectElement>('Pipeline').disabled).toBe(false);
    expect(button('Agente')?.disabled).toBe(false);
    await onHistoryPage(() => expect(historyEntries().every(linksToDetail)).toBe(true));
  }

  // ---- (a) streaming ----

  it('streams named SSE events into stage status, accumulated output and the final summary', async () => {
    await render();
    await startRun();

    expect(server.calls).toHaveLength(1);
    expect(server.lastCall.url).toBe('/api/pipelines/code-dev-pipeline/stream');
    expect(server.lastCall.init.method).toBe('POST');
    expect(JSON.parse(String(server.lastCall.init.body))).toEqual({
      input: PROMPT,
      model: 'llama3.2:3b',
    });
    expect(server.lastSignal.aborted).toBe(false);

    // Running state: controls locked, cancel offered, the run line announces the run (S10: no separate progress bar).
    expect(button('Ejecutar pipeline')).toBeNull();
    expect(button('Cancelar')?.disabled).toBe(false);
    expect(prompt().disabled).toBe(true);
    expect(byLabel<HTMLSelectElement>('Pipeline').disabled).toBe(true);
    expect(byLabel<HTMLSelectElement>('Modelo').disabled).toBe(true);
    expect(button('Agente')?.disabled).toBe(true);
    // S2: viewing a saved run never touches the workbench, so the entries stay available during a run.
    await onHistoryPage(() => expect(historyEntries().every(linksToDetail)).toBe(true));
    expect(runLine()).toBe('Ejecutando');
    expect(stages().map((s) => text(s.querySelector('.st-word')))).toEqual(['en espera', 'en espera']);

    await sendAndSettle('step_started', {
      stepIndex: 0,
      stepId: 'generate-code',
      displayName: 'Generar código',
      model: 'llama3.2:3b',
    });
    expect(text(stage('Generar código'))).toContain('ejecutando');
    expect(toggle('Generar código').getAttribute('aria-expanded')).toBe('true');
    expect(runLine()).toBe('Ejecutando Generar código');
    expect(text(stage('Code review'))).toContain('en espera');
    expect(text(root)).toContain('Generando respuesta con llama3.2:3b...');
    expect(output('Generar código')).toBeNull();

    // A chunk event split across two network reads is buffered and accumulated.
    server.sendRaw('event:step_chunk\ndata:{"stepIndex":0,"chunk":"record Money("}\n\nevent:step_ch');
    await settle();
    expect(output('Generar código')).toBe('record Money(');
    server.sendRaw('unk\ndata:{"stepIndex":0,"chunk":"BigDecimal amount) {}"}\n\n');
    await settle();
    expect(output('Generar código')).toBe('record Money(BigDecimal amount) {}');
    expect(text(stage('Generar código'))).toContain('ejecutando');

    await sendAndSettle('step_completed', {
      stepIndex: 0,
      result: stepResult(0, { output: 'record Money(BigDecimal amount) {}', durationMs: 1200 }),
    });
    expect(text(stage('Generar código'))).toContain('completada');
    expect(text(stage('Generar código'))).toContain('1.2 s');
    expect(text(stage('Code review'))).toContain('en espera');

    await sendAndSettle('step_started', {
      stepIndex: 1,
      stepId: 'review-code',
      displayName: 'Code review',
      model: 'llama3.2:3b',
    });
    expect(text(stage('Code review'))).toContain('ejecutando');
    expect(toggle('Code review').getAttribute('aria-expanded')).toBe('true');
    expect(toggle('Generar código').getAttribute('aria-expanded')).toBe('false');
    await sendAndSettle('step_chunk', { stepIndex: 1, chunk: 'LGTM' });
    expect(output('Code review')).toBe('LGTM');
    await sendAndSettle('step_completed', {
      stepIndex: 1,
      result: stepResult(1, { output: 'LGTM', durationMs: 900 }),
    });
    await sendAndSettle('pipeline_completed', { result: pipelineResult({ totalDurationMs: 2500 }) });
    await sendAndSettle('run_saved', { runId: 'run-42' });

    // Still running until the stream closes, so the run line does not say "Completada" yet.
    expect(button('Cancelar')).not.toBeNull();
    expect(runLine()).not.toContain('Completada');

    server.close();
    await settle();
    http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
    await settle();

    expect(runLine()).toContain('Completada en 2.5 s');
    expect(text(stage('Code review'))).toContain('completada');
    expect(text(stage('Code review'))).toContain('900 ms');
    expect(alerts()).toEqual([]);
    await expectControlsEnabled();
    expect(prompt().value).toBe(PROMPT);

    // Both stage outputs remain inspectable: the last one is open, the first folds to a preview and opens on demand.
    expect(output('Generar código')).toBe('record Money(BigDecimal amount) {}');
    expect(output('Code review')).toBe('LGTM');
    expect(toggle('Code review').getAttribute('aria-expanded')).toBe('true');
    expect(toggle('Generar código').getAttribute('aria-expanded')).toBe('false');
    await clickAndSettle(toggle('Generar código'));
    expect(toggle('Generar código').getAttribute('aria-expanded')).toBe('true');

    await wait(60);
    fixture.detectChanges();
    // The single live region also notes the save (S1).
    expect(announcement()).toBe('Ejecución completada en 2.5 s. Guardada en el historial.');
  });

  // ---- (b) cancel mid-run ----

  it('cancels mid-run: aborts the fetch, shows the cancelled state and re-enables controls', async () => {
    await render();
    await startRun();
    await sendAndSettle('step_started', {
      stepIndex: 0,
      stepId: 'generate-code',
      displayName: 'Generar código',
      model: 'llama3.2:3b',
    });
    await sendAndSettle('step_chunk', { stepIndex: 0, chunk: 'record Mon' });
    const signal = server.lastSignal;
    expect(signal.aborted).toBe(false);

    await clickAndSettle(button('Cancelar'));

    expect(signal.aborted).toBe(true);
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(runLine()).toBe('Cancelada');
    expect(text(stage('Generar código'))).toContain('cancelada');
    // The run is over: the stage that never started did not run (it is no longer "en espera").
    expect(text(stage('Code review'))).toContain('no se ejecutó');
    expect(output('Generar código')).toBe('record Mon');
    expect(alerts()).toEqual([]);
    await expectControlsEnabled();
    expect(prompt().value).toBe(PROMPT);
    await onHistoryPage(() => expect(historyEntries()).toHaveLength(1));

    await wait(60);
    fixture.detectChanges();
    expect(announcement()).toBe('Ejecución cancelada.');

    // A new run can start with a fresh, non-aborted request.
    await clickAndSettle(button('Ejecutar pipeline'));
    expect(server.calls).toHaveLength(2);
    expect(server.lastSignal).not.toBe(signal);
    expect(server.lastSignal.aborted).toBe(false);
    expect(text(stage('Generar código'))).toContain('en espera');
    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
  });

  // ---- (c) history persistence ----

  it('refreshes the history after run_saved and opens the saved run detail', async () => {
    await render();
    await onHistoryPage(() =>
      expect(historyEntries().map((b) => text(b.closest('tr')))).toEqual([expect.stringContaining('Pipeline de Desarrollo')]),
    );

    await startRun();
    await sendAndSettle('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
    await sendAndSettle('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'record Money() {}' }) });
    await sendAndSettle('step_started', { stepIndex: 1, displayName: 'Code review', model: 'llama3.2:3b' });
    await sendAndSettle('step_completed', { stepIndex: 1, result: stepResult(1, { output: 'LGTM' }) });
    await sendAndSettle('pipeline_completed', { result: pipelineResult() });
    await sendAndSettle('run_saved', { runId: 'run-42' });
    server.close();
    await settle();

    http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
    await settle();

    await goTo('/historial');
    const entries = historyEntries();
    expect(entries).toHaveLength(2);
    expect(text(entries[0].closest('tr'))).toContain('Pipeline de Desarrollo');
    expect(text(entries[0].closest('tr'))).toContain('Completado');
    // S6: the history shows totals in seconds with one decimal.
    expect(text(entries[0].closest('tr'))).toContain('2.5 s');
    expect(text(entries[0].closest('tr'))).toContain('llama3.2:3b');
    // Stored as 'Corrida anterior'; labelled with the current catalog name of its pipeline id.
    expect(text(entries[1].closest('tr'))).toContain('Pipeline de Desarrollo');
    expect(text(entries[1].closest('tr'))).toContain('Error');

    // Open the older saved run from the list, on its own page (S2).
    await clickAndSettle(entries[1]);
    expect(TestBed.inject(Router).url).toBe('/historial/run-1');
    http.expectOne('/api/runs/run-1').flush({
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
    });
    await settle();

    expect(text(root.querySelector('main dl.run-summary'))).toContain('qwen2.5:7b');
    expect(document.title).toBe('Pipeline de Desarrollo — Historial | Orkestra');
    expect(text(root.querySelector('[aria-labelledby="run-spec-heading"]'))).toContain('Implementa un CuitValidator');
    expect(runSummary()).toContain('Error');
    expect(runSummary()).toContain('800 ms');
    expect(text(detailStage('Generar código'))).toContain('Completado');
    expect(text(detailStage('Code review'))).toContain('Error');
    expect(output('Generar código')).toBe('class CuitValidator {}');

    await clickAndSettle(detailStage('Code review'));
    expect(detailStage('Code review').getAttribute('aria-current')).toBe('step');
    expect(alerts()).toEqual(['Ollama timeout']);

    // Leaving the saved run: back to the table, and the workbench still holds its own run (S2).
    await clickAndSettle(link('Volver al historial'));
    expect(TestBed.inject(Router).url).toBe('/historial');
    await goTo('/');
    expect(text(root)).not.toContain('Inspeccionando corrida guardada');
    expect(prompt().value).toBe(PROMPT);
    expect(runLine()).toBe('Completada en 2.5 s');
    expect(stages().map((s) => text(s).includes('completada'))).toEqual([true, true]);
    expect(alerts()).toEqual([]);
  });

  it('shows a not-found state when a saved run cannot be loaded and keeps the history usable', async () => {
    await render();
    await goTo('/historial');

    await clickAndSettle(historyEntries()[0]);
    http
      .expectOne('/api/runs/run-1')
      .flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    await settle();

    // S2: the run's page shows a not-found state with a link back (no workbench alert).
    expect(TestBed.inject(Router).url).toBe('/historial/run-1');
    expect(text(root.querySelector('main h1'))).toBe('Ejecución no encontrada');
    expect(alerts()).toEqual([]);
    await clickAndSettle(link('Volver al historial'));
    expect(historyEntries().every(linksToDetail)).toBe(true);

    await clickAndSettle(button('Actualizar historial de ejecuciones'));
    http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
    await settle();
    expect(historyEntries()).toHaveLength(2);

    await goTo('/');
    expect(text(root)).not.toContain('Inspeccionando corrida guardada');
  });

  // ---- (d) error states ----

  it('shows the backend message when the stream request fails with an HTTP error and recovers on retry', async () => {
    await render();
    server.respondWithHttpError(500, { message: 'Ollama no está disponible' });
    await startRun();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(alerts()).toEqual(['Error: Ollama no está disponible']);
    expect(runLine()).toBe('Error');
    // The run ended before any stage started: they did not run (no longer waiting).
    expect(stages().map((s) => text(s).includes('no se ejecutó'))).toEqual([true, true]);
    await expectControlsEnabled();
    expect(prompt().value).toBe(PROMPT);

    // Retrying clears the alert as soon as the new run starts.
    await clickAndSettle(button('Ejecutar pipeline'));
    expect(server.calls).toHaveLength(2);
    expect(alerts()).toEqual([]);
    expect(button('Cancelar')).not.toBeNull();
    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
    expect(alerts()).toEqual([]);
    await expectControlsEnabled();
  });

  it('falls back to the HTTP status when the error body is not JSON', async () => {
    await render();
    server.respondWithHttpError(503);
    await startRun();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(alerts()).toEqual(['Error: Error HTTP 503 al iniciar el streaming.']);
    expect(runLine()).toBe('Error');
    await expectControlsEnabled();
  });

  it('shows an alert when the backend is unreachable while starting a run', async () => {
    await render();
    server.respondWithNetworkError(new TypeError('Failed to fetch'));
    await startRun();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(alerts()).toEqual(['Error: Failed to fetch']);
    expect(runLine()).toBe('Error');
    await expectControlsEnabled();
  });

  it('renders step_failed and pipeline_failed as visible errors and re-enables the UI', async () => {
    await render();
    await startRun();
    await sendAndSettle('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
    await sendAndSettle('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'record Money() {}' }) });
    await sendAndSettle('step_started', { stepIndex: 1, displayName: 'Code review', model: 'llama3.2:3b' });
    await sendAndSettle('step_chunk', { stepIndex: 1, chunk: 'Revisando' });
    await sendAndSettle('step_failed', {
      stepIndex: 1,
      result: stepResult(1, { output: '', durationMs: 300, status: 'FAILED', errorMessage: 'Ollama timeout' }),
    });

    expect(text(stage('Code review'))).toContain('error');
    expect(output('Code review')).toBe('Revisando');
    // S10: the run error repeats the failed stage's own message, so only the stage's alert is shown.
    expect(alerts()).toEqual(['Ollama timeout']);

    await sendAndSettle('pipeline_failed', {
      result: pipelineResult({ status: 'FAILED', totalDurationMs: 1500, errorMessage: 'Pipeline abortado en Code review' }),
    });
    expect(alerts()).toEqual(['Error: Pipeline abortado en Code review', 'Ollama timeout']);

    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(runLine()).toBe('Error en Code review');
    expect(text(root.querySelector('main .run-time'))).toBe('1.5 s');
    expect(text(stage('Generar código'))).toContain('completada');
    expect(text(stage('Code review'))).toContain('error');
    expect(alerts()).toEqual(['Error: Pipeline abortado en Code review', 'Ollama timeout']);
    await expectControlsEnabled();
  });

  it('shows an alert when the catalog cannot be loaded and keeps the rest of the UI usable', async () => {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    http
      .expectOne('/api/pipelines')
      .flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    expect(alerts()).toEqual([
      'Error: No se pudo conectar con la API en /api. Verificá que el backend Spring Boot esté corriendo en el puerto 8080.',
    ]);
    // No pipeline is available, so running is impossible even with a prompt.
    expect(byLabel<HTMLSelectElement>('Pipeline').options).toHaveLength(0);
    expect(stages()).toEqual([]);
    await typePrompt(PROMPT);
    expect(button('Ejecutar pipeline')?.disabled).toBe(true);
    expect(server.calls).toHaveLength(0);

    // The rest of the workbench stays interactive.
    expect(prompt().disabled).toBe(false);
    await goTo('/historial');
    expect(historyEntries()).toHaveLength(1);
    expect(linksToDetail(historyEntries()[0])).toBe(true);
    await clickAndSettle(button('Actualizar historial de ejecuciones'));
    http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
    await settle();
    expect(historyEntries()).toHaveLength(2);
  });
});
