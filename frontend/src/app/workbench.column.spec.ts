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
 * The Workbench as one reading column (S10, T10a, artboard 01): the prompt, a quiet controls line,
 * and the run as one section per stage (a disclosure row with a bar on a shared time axis, and the
 * stage output under it). Covers the four states (Reposo, Ejecutando, Completada, Error), the stage
 * disclosure, the prediction of a pending stage, the elapsed time, cancel, the saved notice, the
 * disabled controls and the single live region.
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
  {
    id: 'user-stories-pipeline',
    displayName: 'Historias de usuario',
    description: 'Historias -> Gherkin',
    steps: [{ stepId: 'write-stories', agentId: 'story-writer', displayName: 'Historias' }],
  },
];
const AGENTS = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b', 'qwen2.5:7b'] };

function summary(id: string, steps: [string, string, string, number][]) {
  return {
    id,
    pipelineId: 'code-dev-pipeline',
    pipelineName: 'Pipeline de Desarrollo',
    model: 'llama3.2:3b',
    status: 'COMPLETED',
    totalDurationMs: 0,
    stepCount: steps.length,
    createdAt: '2026-01-10T12:00:00Z',
    steps: steps.map(([stepId, agentId, status, durationMs], stepIndex) => ({
      stepIndex,
      stepId,
      agentId,
      displayName: stepId,
      status,
      durationMs,
    })),
  };
}
/** Medians: "Generar código" 2000 ms (1000, 3000); "Code review" 500 ms. */
const HISTORY = [
  summary('run-a', [
    ['generate-code', 'code-generator', 'COMPLETED', 1000],
    ['review-code', 'code-reviewer', 'COMPLETED', 500],
  ]),
  summary('run-b', [['generate-code', 'code-generator', 'COMPLETED', 3000]]),
];
const NEW_RUN = { ...summary('run-42', []), totalDurationMs: 2500 };

const PROMPT = 'Crea un record Money inmutable';

function stepResult(index: number, over: Record<string, unknown> = {}) {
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
    ...over,
  };
}
const pipelineResult = (over: Record<string, unknown> = {}) => ({
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  originalInput: PROMPT,
  model: 'llama3.2:3b',
  steps: [],
  totalDurationMs: 2500,
  status: 'COMPLETED',
  errorMessage: null,
  ...over,
});

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Workbench reading column (S10, T10a)', () => {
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
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
        { provide: CLOCK, useValue: () => now },
      ],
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

  async function render(runs: unknown[] = HISTORY): Promise<void> {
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

  const button = (name: string): HTMLButtonElement | null =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => (b.getAttribute('aria-label') ?? text(b)) === name,
    ) ?? null;
  const prompt = () => root.querySelector<HTMLTextAreaElement>('#prompt-input')!;
  const runLine = () => root.querySelector<HTMLElement>('main .run-line')!;
  const sections = () => Array.from(root.querySelectorAll<HTMLElement>('main ol[aria-label="Etapas del pipeline"] > li'));
  const section = (name: string) => sections().find((s) => text(s.querySelector('h3')).includes(name))!;
  const toggle = (name: string) => section(name).querySelector<HTMLButtonElement>('h3 button');
  const word = (name: string) => text(section(name).querySelector('.st-word'));
  const barText = (name: string) => text(section(name).querySelector('.tbar .visually-hidden'));
  const alerts = () => Array.from(root.querySelectorAll('[role="alert"]')).map(text);
  const announcement = () => text(root.querySelector('[aria-live="polite"]'));
  const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  /** Text of the output region labelled "Salida generada por <name>", or null when not rendered. */
  function output(name: string): string | null {
    const region = Array.from(root.querySelectorAll('[role="region"]')).find((r) => {
      const id = r.getAttribute('aria-labelledby');
      return id && text(root.querySelector(`#${id}`)) === `Salida generada por ${name}`;
    });
    return region ? (region.textContent ?? '') : null;
  }
  const isFolded = (name: string) => section(name).querySelector('.out')!.classList.contains('fold');

  async function typePrompt(value: string): Promise<void> {
    prompt().value = value;
    prompt().dispatchEvent(new Event('input'));
    await settle();
  }
  async function startRun(): Promise<void> {
    await typePrompt(PROMPT);
    button('Ejecutar pipeline')!.click();
    await settle();
  }
  async function send(event: string, data: unknown): Promise<void> {
    server.send(event, data);
    await settle();
  }
  async function endStream(runs: unknown[] = HISTORY): Promise<void> {
    server.close();
    await settle();
    http.expectOne('/api/runs').flush(runs);
    await settle();
  }
  const started = (index: number) =>
    send('step_started', { stepIndex: index, displayName: PIPELINES[0].steps[index].displayName, model: 'llama3.2:3b' });

  // ---- column layout and the controls line ----

  it('is one column: the prompt, then a controls line, then the run; no side column, waterfall or output panel', async () => {
    await render();

    const main = root.querySelector('main')!;
    const form = main.querySelector('form')!;
    expect(main.querySelector('h1')?.id).toBe('workbench-heading');
    expect(main.querySelector('h1')!.classList.contains('visually-hidden')).toBe(true);
    expect(form.getAttribute('aria-label')).toBe('Especificación');
    expect(form.contains(prompt())).toBe(true);

    const controls = form.querySelector('.controls')!;
    expect(follows(prompt(), controls)).toBe(true);
    const list = main.querySelector('ol[aria-label="Etapas del pipeline"]')!;
    expect(follows(form, list)).toBe(true);

    // Controls line: Pipeline | Agente, model, target and the run button, all in one row.
    const group = controls.querySelector('[role="group"][aria-label="Modo de ejecución"]')!;
    expect(Array.from(group.querySelectorAll('button')).map(text)).toEqual(['Pipeline', 'Agente']);
    expect(group.querySelectorAll('button')[0].getAttribute('aria-pressed')).toBe('true');
    expect(group.querySelectorAll('button')[1].getAttribute('aria-pressed')).toBe('false');
    // Quiet selects keep their accessible names as visually hidden labels.
    for (const [id, name] of [['model-select', 'Modelo'], ['target-select', 'Pipeline']]) {
      const label = root.querySelector<HTMLLabelElement>(`label[for="${id}"]`)!;
      expect(text(label)).toBe(name);
      expect(label.classList.contains('visually-hidden')).toBe(true);
      expect(controls.contains(root.querySelector(`#${id}`))).toBe(true);
    }
    expect(Array.from(root.querySelector<HTMLSelectElement>('#model-select')!.options).map(text)).toEqual([
      'llama3.2:3b',
      'qwen2.5:7b',
    ]);
    const run = button('Ejecutar pipeline')!;
    expect(controls.contains(run)).toBe(true);
    expect(text(run)).toBe('Ejecutar · Ctrl+Enter');

    // What the column replaces.
    expect(root.querySelector('section[aria-labelledby="steps-heading"]')).toBeNull();
    expect(root.querySelector('section[aria-labelledby="output-heading"]')).toBeNull();
    expect(root.querySelector('progress')).toBeNull();
  });

  it('switches to the agent: the tab, the label of the target select and a single stage', async () => {
    await render();
    button('Agente')!.click();
    await settle();

    expect(button('Agente')!.getAttribute('aria-pressed')).toBe('true');
    expect(text(root.querySelector('label[for="target-select"]'))).toBe('Agente');
    expect(text(runLine())).toBe('Etapa del agente');
    expect(root.querySelectorAll('main ol[aria-label="Etapa del agente"] > li')).toHaveLength(1);
    expect(button('Ejecutar agente')).not.toBeNull();
  });

  // ---- the prompt and Ctrl/Cmd+Enter ----

  it('runs with Ctrl+Enter or Cmd+Enter only when the prompt is not blank, and with the prompt as typed', async () => {
    await render();
    const press = (modifier: 'ctrlKey' | 'metaKey') => {
      const event = new KeyboardEvent('keydown', { key: 'Enter', [modifier]: true, bubbles: true, cancelable: true });
      prompt().dispatchEvent(event);
      return event;
    };

    expect(prompt().placeholder).not.toBe('');
    expect(button('Ejecutar pipeline')!.disabled).toBe(true);
    const blank = press('ctrlKey');
    await settle();
    expect(blank.defaultPrevented).toBe(false);
    expect(server.calls).toHaveLength(0);

    await typePrompt(PROMPT);
    expect(button('Ejecutar pipeline')!.disabled).toBe(false);
    expect(press('ctrlKey').defaultPrevented).toBe(true);
    await settle();
    expect(server.calls).toHaveLength(1);
    expect(server.lastCall.url).toBe('/api/pipelines/code-dev-pipeline/stream');
    expect(JSON.parse(String(server.lastCall.init.body))).toEqual({ input: PROMPT, model: 'llama3.2:3b' });
    await endStream();
    expect(prompt().value).toBe(PROMPT);

    press('metaKey');
    await settle();
    expect(server.calls).toHaveLength(2);
    await endStream();
  });

  it('lists the examples under the controls only while idle and loads one without running', async () => {
    await render();
    const list = Array.from(root.querySelectorAll('ul')).find(
      (ul) => text(root.querySelector(`#${ul.getAttribute('aria-labelledby')}`)) === 'Ejemplos',
    )!;
    expect(list).toBeTruthy();
    expect(follows(root.querySelector('.controls')!, list)).toBe(true);
    const items = Array.from(list.querySelectorAll<HTMLButtonElement>('li > button'));
    expect(items.map(text)).toEqual(['Clase Money inmutable', 'Validador de CUIT', 'RateLimiter en memoria']);

    items[1].click();
    await settle();
    expect(prompt().value).toContain('CuitValidator');
    expect(items[1].getAttribute('aria-current')).toBe('true');
    expect(server.calls).toHaveLength(0);

    button('Ejecutar pipeline')!.click();
    await settle();
    expect(root.querySelector('ul[aria-labelledby="presets-heading"]')).toBeNull();
    await endStream();
  });

  // ---- the four states ----

  it('Reposo: the stages wait on one shared axis with their predicted bars and nothing is expanded', async () => {
    await render();

    expect(runLine().dataset['phase']).toBe('idle');
    expect(text(runLine())).toBe('Etapas del pipeline');
    expect(sections().map((s) => text(s.querySelector('h3')))).toEqual(['○ Generar código', '○ Code review']);
    expect(sections().map((s) => text(s.querySelector('.st-word')))).toEqual(['en espera', 'en espera']);
    expect(sections().map((s) => s.dataset['tone'])).toEqual(['pend', 'pend']);
    // Waiting stages are not disclosures and show no output.
    expect(root.querySelectorAll('main li h3 button')).toHaveLength(0);
    expect(root.querySelectorAll('main li .out')).toHaveLength(0);
    expect(text(section('Generar código').querySelector('.st-time'))).toBe('—');
    // The axis is drawn once, above the rows, and hidden from assistive technology.
    const axes = root.querySelectorAll('main .axis');
    expect(axes).toHaveLength(1);
    expect(axes[0].getAttribute('aria-hidden')).toBe('true');
    expect(follows(axes[0], sections()[0])).toBe(true);
    expect(text(axes[0].querySelector('span:last-child'))).toBe('2.5 s');
    expect(root.querySelector('main')!.textContent).toContain('Cada etapa aparece acá mientras se ejecuta.');
    expect(root.querySelector('main')!.textContent).not.toContain('Sin corridas anteriores');
    expect(alerts()).toEqual([]);
  });

  it('Reposo without history: no bars, no axis and no invented numbers', async () => {
    await render([]);

    expect(root.querySelectorAll('main .axis')).toHaveLength(0);
    expect(root.querySelectorAll('main .seg')).toHaveLength(0);
    expect(root.querySelector('main')!.textContent).toContain('Sin corridas anteriores para comparar');
    expect(sections().map((s) => text(s.querySelector('.st-time')))).toEqual(['—', '—']);
    expect(barText('Generar código')).toBe('Sin duración; sin mediana previa');
    expect(root.querySelector('main')!.textContent).not.toContain('ahora');
  });

  it('Ejecutando: the running stage is the amber focal point and expands by itself; the rest wait', async () => {
    await render();
    await startRun();
    expect(runLine().dataset['phase']).toBe('running');
    expect(text(runLine().querySelector('.run-title'))).toBe('Ejecutando');

    await started(0);
    expect(text(runLine().querySelector('.run-title'))).toBe('Ejecutando Generar código');
    expect(section('Generar código').dataset['tone']).toBe('run');
    expect(word('Generar código')).toBe('ejecutando');
    expect(text(section('Generar código').querySelector('h3'))).toContain('●');
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('true');
    expect(text(root)).toContain('Generando respuesta con llama3.2:3b...');
    expect(section('Generar código').querySelector('.seg.live')).not.toBeNull();
    expect(section('Generar código').querySelector('.head')).not.toBeNull();

    // The pending stage: no disclosure, "en espera", an outlined bar at its predicted position.
    expect(word('Code review')).toBe('en espera');
    expect(toggle('Code review')).toBeNull();
    expect(section('Code review').querySelectorAll('.seg.ghost')).toHaveLength(1);

    // Streaming chunks (one split across two reads) accumulate in the open stage.
    server.sendRaw('event:step_chunk\ndata:{"stepIndex":0,"chunk":"record Money("}\n\nevent:step_ch');
    await settle();
    server.sendRaw('unk\ndata:{"stepIndex":0,"chunk":"BigDecimal amount) {}"}\n\n');
    await settle();
    expect(output('Generar código')).toBe('record Money(BigDecimal amount) {}');
    expect(isFolded('Generar código')).toBe(false);
    // Code stages keep the monospace code presentation.
    expect(section('Generar código').querySelector('.out')!.getAttribute('data-output-kind')).toBe('code');

    // The next stage takes over: the finished one collapses to a preview, the new one opens.
    await send('step_completed', {
      stepIndex: 0,
      result: stepResult(0, { output: 'record Money(BigDecimal amount) {}', durationMs: 1200 }),
    });
    await started(1);
    expect(word('Generar código')).toBe('completada');
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('false');
    expect(isFolded('Generar código')).toBe(true);
    expect(output('Generar código')).toBe('record Money(BigDecimal amount) {}');
    expect(toggle('Code review')!.getAttribute('aria-expanded')).toBe('true');
    expect(text(runLine().querySelector('.run-title'))).toBe('Ejecutando Code review');
    expect(section('Code review').dataset['tone']).toBe('run');
    expect(text(section('Generar código').querySelector('.st-time'))).toBe('1.2 s');
    await endStream();
  });

  it('lets the user toggle any stage, with aria-expanded, and keeps the choice while the run goes on', async () => {
    await render();
    await startRun();
    await started(0);
    await send('step_chunk', { stepIndex: 0, chunk: 'record' });

    const button0 = toggle('Generar código')!;
    expect(button0.getAttribute('aria-controls')).toBe(section('Generar código').querySelector('.out')!.id);
    button0.click();
    await settle();
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('false');
    expect(isFolded('Generar código')).toBe(true);
    // A new chunk does not undo the user's choice.
    await send('step_chunk', { stepIndex: 0, chunk: ' Money' });
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('false');
    expect(output('Generar código')).toBe('record Money');

    await send('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'record Money' }) });
    await started(1);
    toggle('Generar código')!.click();
    await settle();
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('true');
    expect(isFolded('Generar código')).toBe(false);
    toggle('Generar código')!.click();
    await settle();
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('false');
    await endStream();
  });

  it('Completada: "Completada en X s", the last stage open, the earlier ones folded, the saved notice and one live message', async () => {
    await render();
    await startRun();
    await started(0);
    await send('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'record Money() {}', durationMs: 1200 }) });
    await started(1);
    await send('step_chunk', { stepIndex: 1, chunk: 'LGTM' });
    await send('step_completed', { stepIndex: 1, result: stepResult(1, { output: 'LGTM', durationMs: 900 }) });
    await send('pipeline_completed', { result: pipelineResult({ totalDurationMs: 2500 }) });
    await send('run_saved', { runId: 'run-42' });
    // Still running until the stream closes.
    expect(runLine().dataset['phase']).toBe('running');
    expect(button('Cancelar')).not.toBeNull();

    await endStream([NEW_RUN, ...HISTORY]);
    expect(runLine().dataset['phase']).toBe('completed');
    expect(text(runLine().querySelector('.run-title'))).toBe('Completada en 2.5 s');
    expect(word('Generar código')).toBe('completada');
    expect(word('Code review')).toBe('completada');
    expect(text(section('Code review').querySelector('.st-time'))).toBe('900 ms');
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('false');
    expect(toggle('Code review')!.getAttribute('aria-expanded')).toBe('true');
    expect(isFolded('Generar código')).toBe(true);
    expect(isFolded('Code review')).toBe(false);
    expect(output('Generar código')).toBe('record Money() {}');
    expect(alerts()).toEqual([]);
    expect(button('Ejecutar pipeline')!.disabled).toBe(false);

    // Saved notice inside the run line: a link to the history, no extra live region.
    const notice = root.querySelector<HTMLElement>('main .saved-notice')!;
    expect(runLine().contains(notice)).toBe(true);
    expect(text(notice)).toContain('Guardada · Ver en historial');
    expect(notice.querySelector('a')!.getAttribute('href')).toBe('/historial');
    expect(notice.getAttribute('aria-live')).toBeNull();
    await wait(60);
    fixture.detectChanges();
    expect(announcement()).toBe('Ejecución completada en 2.5 s. Guardada en el historial.');
    expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);

    button('Cerrar aviso de ejecución guardada')!.click();
    await settle();
    expect(root.querySelector('main .saved-notice')).toBeNull();
  });

  it('Error: "Error en <etapa>", the failed stage open with its message as an alert, the earlier one folded', async () => {
    await render();
    await startRun();
    await started(0);
    await send('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'record Money() {}' }) });
    await started(1);
    await send('step_chunk', { stepIndex: 1, chunk: 'Revisando' });
    await send('step_failed', {
      stepIndex: 1,
      result: stepResult(1, { output: '', durationMs: 300, status: 'FAILED', errorMessage: 'Ollama timeout' }),
    });
    await send('pipeline_failed', {
      result: pipelineResult({ status: 'FAILED', totalDurationMs: 1500, errorMessage: 'Pipeline abortado en Code review' }),
    });
    await endStream();

    expect(runLine().dataset['phase']).toBe('failed');
    expect(text(runLine().querySelector('.run-title'))).toBe('Error en Code review');
    expect(text(runLine().querySelector('.run-time'))).toBe('1.5 s');
    expect(section('Code review').dataset['tone']).toBe('err');
    expect(word('Code review')).toBe('error');
    expect(text(section('Code review').querySelector('h3'))).toContain('✕');
    expect(toggle('Code review')!.getAttribute('aria-expanded')).toBe('true');
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('false');
    expect(output('Code review')).toBe('Revisando');
    // The stage's own message is an alert inside its section; the run-level one comes from the banner.
    expect(Array.from(section('Code review').querySelectorAll('[role="alert"]')).map(text)).toEqual(['Ollama timeout']);
    expect(alerts()).toEqual(['Error: Pipeline abortado en Code review', 'Ollama timeout']);
    expect(section('Code review').querySelector('.xm')).not.toBeNull();
    expect(button('Ejecutar pipeline')!.disabled).toBe(false);

    // Retrying runs the same prompt again and clears the alerts.
    button('Reintentar')!.click();
    await settle();
    expect(server.calls).toHaveLength(2);
    expect(alerts()).toEqual([]);
    expect(button('Cancelar')).not.toBeNull();
    await endStream();
  });

  it('does not repeat in the banner an error that the failed stage already shows as an alert', async () => {
    await render();
    await startRun();
    await started(0);
    await send('step_failed', {
      stepIndex: 0,
      result: stepResult(0, { output: '', durationMs: 300, status: 'FAILED', errorMessage: 'Ollama timeout' }),
    });

    expect(alerts()).toEqual(['Ollama timeout']);
    expect(root.querySelector('app-error-banner .error-banner')).toBeNull();
    await endStream();
  });

  it('Error before any stage starts: the stages did not run and the message comes from the banner', async () => {
    await render();
    server.respondWithHttpError(500, { message: 'Ollama no está disponible' });
    await startRun();
    http.expectOne('/api/runs').flush(HISTORY);
    await settle();

    expect(runLine().dataset['phase']).toBe('failed');
    expect(text(runLine().querySelector('.run-title'))).toBe('Error');
    expect(sections().map((s) => text(s.querySelector('.st-word')))).toEqual(['no se ejecutó', 'no se ejecutó']);
    expect(alerts()).toEqual(['Error: Ollama no está disponible']);
    // A stage that never ran is not projected after the run ended.
    expect(root.querySelectorAll('main .seg.ghost')).toHaveLength(0);
  });

  // ---- prediction, elapsed time ----

  it('draws a pending stage as an outlined bar at its predicted position, from the history medians', async () => {
    await render();

    const [first, second] = sections().map((s) => s.querySelector<HTMLElement>('.seg.ghost')!);
    // Scale 0–2.5 s: first stage 0–2.0 s (80 %), second 2.0–2.5 s (20 %).
    expect(parseFloat(first.style.left)).toBeCloseTo(0, 1);
    expect(parseFloat(first.style.width)).toBeCloseTo(80, 1);
    expect(parseFloat(second.style.left)).toBeCloseTo(80, 1);
    expect(parseFloat(second.style.width)).toBeCloseTo(20, 1);
    expect(barText('Generar código')).toBe('Prevista desde 0 ms hasta 2.0 s; mediana 2.0 s de 2 corridas anteriores');
    expect(barText('Code review')).toBe('Prevista desde 2.0 s hasta 2.5 s; mediana 500 ms de 1 corrida anterior');
    expect(section('Code review').querySelector('.tbar')!.getAttribute('title')).toBe('mediana 500 ms de 1 corrida anterior');
  });

  it('shows the moving elapsed time once in the run line and the stage elapsed time in its row', async () => {
    await render();
    await startRun();
    await started(0);

    now = 11_500;
    await wait(300);
    fixture.detectChanges();
    expect(text(runLine().querySelector('.run-time'))).toBe('1.5 s');
    expect(text(section('Generar código').querySelector('.st-time'))).toBe('1.5 s');
    expect(barText('Generar código')).toBe('Desde 0 ms, en curso hace 1.5 s; mediana 2.0 s de 2 corridas anteriores');

    now = 13_000;
    await wait(300);
    fixture.detectChanges();
    expect(text(runLine().querySelector('.run-time'))).toBe('3.0 s');

    // The second stage's elapsed time adds to the first one's measured duration.
    await send('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'x', durationMs: 3000 }) });
    now = 13_500;
    await started(1);
    now = 14_000;
    await wait(300);
    fixture.detectChanges();
    expect(text(runLine().querySelector('.run-time'))).toBe('3.5 s');
    expect(text(section('Code review').querySelector('.st-time'))).toBe('500 ms');
    expect(word('Generar código')).toBe('completada');
    await endStream();
  });

  // ---- cancel ----

  it('cancels: aborts the request, shows "Cancelada" with the partial output and re-enables the controls', async () => {
    await render();
    await startRun();
    await started(0);
    await send('step_chunk', { stepIndex: 0, chunk: 'record Mon' });
    const signal = server.lastSignal;
    expect(button('Cancelar')!.disabled).toBe(false);

    button('Cancelar')!.click();
    await settle();
    expect(signal.aborted).toBe(true);
    http.expectOne('/api/runs').flush(HISTORY);
    await settle();

    expect(runLine().dataset['phase']).toBe('cancelled');
    expect(text(runLine().querySelector('.run-title'))).toBe('Cancelada');
    expect(word('Generar código')).toBe('cancelada');
    expect(word('Code review')).toBe('no se ejecutó');
    expect(output('Generar código')).toBe('record Mon');
    expect(toggle('Generar código')!.getAttribute('aria-expanded')).toBe('true');
    expect(alerts()).toEqual([]);
    expect(button('Cancelar')).toBeNull();
    expect(button('Ejecutar pipeline')!.disabled).toBe(false);
    expect(prompt().disabled).toBe(false);
    expect(prompt().value).toBe(PROMPT);
    await wait(60);
    fixture.detectChanges();
    expect(announcement()).toBe('Ejecución cancelada.');
  });

  // ---- disabled controls, copy, live region ----

  it('disables every control during a run with the reason in a title, and has a single live region throughout', async () => {
    await render();
    const locked = () => [
      ...Array.from(root.querySelectorAll<HTMLElement>('main form [role="group"] button')),
      root.querySelector<HTMLElement>('#model-select')!,
      root.querySelector<HTMLElement>('#target-select')!,
      prompt(),
    ];
    expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
    expect(locked().every((el) => !el.hasAttribute('disabled') && el.getAttribute('title') === null)).toBe(true);

    await startRun();
    expect(locked()).toHaveLength(5);
    expect(locked().every((el) => el.hasAttribute('disabled'))).toBe(true);
    expect(locked().every((el) => el.getAttribute('title') === 'Bloqueado durante la corrida')).toBe(true);
    expect(text(root)).not.toContain('Selectores bloqueados durante la corrida');
    expect(text(button('Cancelar'))).toBe('Cancelar');
    expect(root.querySelector('ul[aria-labelledby="presets-heading"]')).toBeNull();
    expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);

    await started(0);
    await send('step_chunk', { stepIndex: 0, chunk: 'x' });
    expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
    await endStream();
    expect(locked().every((el) => !el.hasAttribute('disabled') && el.getAttribute('title') === null)).toBe(true);
    expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
  });

  it('presents the output of prose stages as wrapped text, with the same accessible region', async () => {
    await render();
    const target = root.querySelector<HTMLSelectElement>('#target-select')!;
    target.value = 'user-stories-pipeline';
    target.dispatchEvent(new Event('change'));
    await settle();
    expect(sections().map((s) => text(s.querySelector('h3')))).toEqual(['○ Historias']);

    await typePrompt(PROMPT);
    button('Ejecutar pipeline')!.click();
    await settle();
    await send('step_started', { stepIndex: 0, displayName: 'Historias', model: 'llama3.2:3b' });
    await send('step_chunk', { stepIndex: 0, chunk: '## Historia 1\nComo usuario quiero pagar.' });
    expect(server.lastCall.url).toBe('/api/pipelines/user-stories-pipeline/stream');
    const out = section('Historias').querySelector('.out')!;
    expect(out.getAttribute('data-output-kind')).toBe('text');
    expect(output('Historias')).toBe('## Historia 1\nComo usuario quiero pagar.');
    expect(out.querySelector('[role="region"]')!.tagName).not.toBe('PRE');
    await endStream();
  });

  it('copies a stage output from its own button and announces it through the live region', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await render();
    await startRun();
    await started(0);
    expect(button('Copiar salida de Generar código')).toBeNull();
    await send('step_chunk', { stepIndex: 0, chunk: 'record Money() {}' });
    await send('step_completed', { stepIndex: 0, result: stepResult(0, { output: 'record Money() {}' }) });
    await started(1);

    expect(button('Copiar salida de Code review')).toBeNull();
    // The folded stage offers no copy button until it is opened.
    expect(button('Copiar salida de Generar código')).toBeNull();
    toggle('Generar código')!.click();
    await settle();
    button('Copiar salida de Generar código')!.click();
    await settle();
    expect(writeText).toHaveBeenCalledWith('record Money() {}');
    expect(text(button('Copiar salida de Generar código'))).toBe('Copiado');
    await wait(60);
    fixture.detectChanges();
    expect(announcement()).toBe('Salida de Generar código copiada al portapapeles.');
    await endStream();
  });

  it('keeps the document title, the page heading and the skip link target of the workbench', async () => {
    await render();
    expect(document.title).toBe('Pipelines Multi-Agente | Orkestra');
    expect(text(root.querySelector('#workbench-heading'))).toBe('Orquestador de pipelines');
    expect(root.querySelector('a.skip-link')!.getAttribute('href')).toBe('#workbench-heading');
    root.querySelector<HTMLAnchorElement>('a.skip-link')!.click();
    await settle();
    expect(document.activeElement).toBe(root.querySelector('#workbench-heading'));
    button('Agente')!.click();
    await settle();
    expect(document.title).toBe('Agente Individual | Orkestra');
    expect(text(root.querySelector('#workbench-heading'))).toBe('Ejecución de agente');
  });
});
