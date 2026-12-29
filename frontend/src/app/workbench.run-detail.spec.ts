import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * Run detail with its own URL (S2) and its navigation accessibility (S3): `/historial/:id` loads a
 * saved run into page-local state (banner, summary, specification, waterfall with medians that
 * exclude the run, stage outputs), deep-linkable, with a back link, title and focus; the table rows
 * link to it; 404 and error states; and the workbench (prompt, an in-progress run) is never touched.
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
const AGENTS = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b', 'qwen2.5:7b'] };

function summary(id: string, generateMs: number, reviewMs: number, createdAt: string) {
  return {
    id,
    pipelineId: 'code-dev-pipeline',
    pipelineName: 'Nombre viejo',
    model: 'llama3.2:3b',
    status: 'COMPLETED',
    totalDurationMs: generateMs + reviewMs,
    stepCount: 2,
    createdAt,
    steps: [
      { stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', status: 'COMPLETED', durationMs: generateMs },
      { stepIndex: 1, stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review', status: 'COMPLETED', durationMs: reviewMs },
    ],
  };
}
const RUN_1 = summary('run-1', 500, 300, '2026-01-10T12:00:00Z');
const RUN_2 = summary('run-2', 2000, 1000, '2026-01-09T12:00:00Z');
const RUN_3 = summary('run-3', 4000, 1000, '2026-01-08T12:00:00Z');
const HISTORY = [RUN_1, RUN_2, RUN_3];

const DETAIL_1 = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Nombre viejo',
  originalInput: 'Implementa un CuitValidator',
  model: 'qwen2.5:7b',
  status: 'COMPLETED',
  totalDurationMs: 800,
  errorMessage: null,
  createdAt: '2026-01-10T12:00:00Z',
  steps: [
    {
      stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', model: 'qwen2.5:7b',
      output: 'class CuitValidator {}', durationMs: 500, status: 'COMPLETED', errorMessage: null,
    },
    {
      stepIndex: 1, stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review', model: 'qwen2.5:7b',
      output: 'LGTM', durationMs: 300, status: 'COMPLETED', errorMessage: null,
    },
  ],
};
const AGENT_DETAIL = {
  id: 'run-9',
  pipelineId: 'agent:code-generator',
  pipelineName: 'Generador de código',
  originalInput: 'Crea un record Money inmutable',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 900,
  errorMessage: null,
  createdAt: '2026-01-11T12:00:00Z',
  steps: [
    {
      stepIndex: 0, stepId: 'code-generator', agentId: 'code-generator', displayName: 'Generador de código', model: 'llama3.2:3b',
      output: 'record Money() {}', durationMs: 900, status: 'COMPLETED', errorMessage: null,
    },
  ],
};
const PROMPT = 'Prompt en curso que no se debe perder';
const NAME = 'Pipeline de Desarrollo';

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Run detail route (S2, S3)', () => {
  let http: HttpTestingController;
  let server: SseServerStub;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;
  let router: Router;

  beforeEach(async () => {
    server = new SseServerStub();
    vi.stubGlobal('fetch', server.fetch);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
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

  async function render(runs: unknown[] = HISTORY, url = '/'): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await router.navigateByUrl(url);
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush(runs);
    await settle();
  }

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  async function clickAndSettle(el: HTMLElement | null | undefined): Promise<void> {
    if (!el) {
      throw new Error('Element to click not found');
    }
    el.click();
    await settle();
  }

  async function flushDetail(id: string, body: object): Promise<void> {
    http.expectOne(`/api/runs/${id}`).flush(body);
    await settle();
  }

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  function link(name: string): HTMLAnchorElement | null {
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a'));
    return links.find((a) => (a.getAttribute('aria-label') ?? text(a)) === name) ?? null;
  }

  const heading = () => root.querySelector<HTMLElement>('main h1');
  const history = () => root.querySelector<HTMLElement>('[aria-label="Historial de ejecuciones"]');
  const rowLinks = () => Array.from(history()?.querySelectorAll<HTMLAnchorElement>('tbody th[scope="row"] a') ?? []);
  const bodyRows = () =>
    Array.from(history()?.querySelectorAll<HTMLTableRowElement>('tbody tr') ?? []).filter((tr) => tr.querySelector('th[scope="row"]'));
  const prompt = () => root.querySelector<HTMLTextAreaElement>('#prompt-input');
  const rows = () => Array.from(root.querySelectorAll<HTMLButtonElement>('ol[aria-label="Etapas del pipeline"] > li > button'));
  const row = (name: string) => rows().find((r) => text(r).includes(name))!;
  const barText = (r: Element) => text(r.querySelector('.wf-track .visually-hidden'));
  const announcement = () => text(root.querySelector('[aria-live="polite"]'));
  const alerts = () => Array.from(root.querySelectorAll('[role="alert"]')).map(text);

  function outputOf(name: string): string | null {
    const regions = Array.from(root.querySelectorAll('[role="region"]'));
    const region = regions.find((r) => {
      const id = r.getAttribute('aria-labelledby');
      return id && text(root.querySelector(`#${id}`)) === `Salida generada por ${name}`;
    });
    return region ? (region.textContent ?? '') : null;
  }

  it('renders a deep-linked saved run with summary, specification, waterfall and outputs', async () => {
    await render(HISTORY, '/historial/run-1');
    // Loading state until the run arrives.
    expect(text(heading())).toBe('Cargando ejecución…');

    await flushDetail('run-1', DETAIL_1);
    await wait(60);
    fixture.detectChanges();

    expect(router.url).toBe('/historial/run-1');
    // Named with the current catalog name of its pipeline id.
    expect(text(heading())).toBe(NAME);
    expect(heading()!.id).toBe('run-detail-heading');
    expect(heading()!.getAttribute('tabindex')).toBe('-1');
    expect(document.title).toBe(`${NAME} — Historial | Orkestra`);
    expect(root.querySelector('.history-banner')).toBeNull();

    const dl = root.querySelector('main dl.run-summary')!;
    expect(Array.from(dl.querySelectorAll('dt')).map(text)).toEqual(['Estado', 'Total', 'Modelo', 'Fecha']);
    const values = Array.from(dl.querySelectorAll('dd'));
    expect(values.slice(0, 3).map(text)).toEqual(['Completado', '800 ms', 'qwen2.5:7b']);
    expect(values[3].querySelector('time')?.getAttribute('datetime')).toBe('2026-01-10T12:00:00Z');

    const spec = root.querySelector('[aria-labelledby="run-spec-heading"]')!;
    expect(text(root.querySelector('#run-spec-heading'))).toBe('Especificación');
    expect(text(spec)).toContain('Implementa un CuitValidator');

    const main = root.querySelector('main')!;
    expect(main.querySelector('section[aria-labelledby="steps-heading"]')).not.toBeNull();
    expect(rows()).toHaveLength(2);
    expect(text(row('Generar código'))).toContain('Completado');
    expect(text(root.querySelector('#output-heading'))).toBe('Salida · Generar código');
    expect(outputOf('Generar código')).toBe('class CuitValidator {}');

    // Read-only, but stages stay selectable and all outputs viewable.
    await clickAndSettle(row('Code review'));
    expect(row('Code review').getAttribute('aria-current')).toBe('step');
    expect(outputOf('Code review')).toBe('LGTM');
    await clickAndSettle(button('Ver las 2 etapas'));
    expect(outputOf('Generar código')).toBe('class CuitValidator {}');
    expect(outputOf('Code review')).toBe('LGTM');

    expect(root.querySelector('#prompt-input')).toBeNull();
    expect(root.querySelectorAll('[aria-live]').length).toBe(1);
    expect(announcement()).toBe(`Corrida cargada: ${NAME}.`);
  });

  it('links each table row to its detail route and the back link returns to the table', async () => {
    await render(HISTORY, '/historial');

    expect(rowLinks().map((a) => a.getAttribute('href'))).toEqual(['/historial/run-1', '/historial/run-2', '/historial/run-3']);

    // A click anywhere on the row follows the row's link.
    await clickAndSettle(bodyRows()[1].cells[3] as HTMLElement);
    expect(router.url).toBe('/historial/run-2');
    await flushDetail('run-2', { ...DETAIL_1, id: 'run-2' });

    const back = link('Volver al historial')!;
    expect(back.getAttribute('href')).toBe('/historial');
    await clickAndSettle(back);
    expect(router.url).toBe('/historial');
    expect(rowLinks()).toHaveLength(3);

    // The keyboard path: the row-header link.
    await clickAndSettle(rowLinks()[0]);
    expect(router.url).toBe('/historial/run-1');
    await flushDetail('run-1', DETAIL_1);
    expect(text(heading())).toBe(NAME);
  });

  it('moves focus to the detail heading on navigation and the skip link targets it', async () => {
    await render(HISTORY, '/historial');

    await clickAndSettle(rowLinks()[0]);
    expect(document.activeElement).toBe(heading());
    await flushDetail('run-1', DETAIL_1);
    expect(document.activeElement).toBe(heading());
    expect(document.title).toBe(`${NAME} — Historial | Orkestra`);

    const skip = root.querySelector<HTMLAnchorElement>('a.skip-link')!;
    expect(root.querySelector(skip.getAttribute('href')!)).toBe(heading());
    // The history access stays marked as the current section.
    const access = root.querySelector('header a[href="/historial"]')!;
    expect(access.classList.contains('active')).toBe(true);
    expect(access.getAttribute('aria-current')).toBe('true');
  });

  it('shows a not-found state with a link back for an unknown id', async () => {
    await render(HISTORY, '/historial/nope');
    http.expectOne('/api/runs/nope').flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
    await settle();
    await wait(60);
    fixture.detectChanges();

    expect(text(heading())).toBe('Ejecución no encontrada');
    expect(document.title).toBe('Ejecución no encontrada — Historial | Orkestra');
    expect(text(root.querySelector('main'))).toContain('No existe una ejecución guardada con ese identificador.');
    expect(root.querySelector('section[aria-labelledby="steps-heading"]')).toBeNull();
    expect(button('Reintentar carga de la ejecución')).toBeNull();
    expect(alerts()).toEqual([]);
    expect(announcement()).toBe('Ejecución no encontrada.');

    await clickAndSettle(link('Volver al historial'));
    expect(router.url).toBe('/historial');
    // The workbench shows no error for it.
    await go('/');
    expect(alerts()).toEqual([]);
  });

  it('shows an error state with a retry when the run cannot be loaded', async () => {
    await render(HISTORY, '/historial/run-1');
    http.expectOne('/api/runs/run-1').flush({ message: 'boom' }, { status: 500, statusText: 'Server Error' });
    await settle();

    expect(text(heading())).toBe('No se pudo cargar la ejecución');
    const retry = button('Reintentar carga de la ejecución')!;
    expect(retry).not.toBeNull();
    expect(text(retry)).toBe('Reintentar');
    expect(link('Volver al historial')).not.toBeNull();

    await clickAndSettle(retry);
    expect(text(heading())).toBe('Cargando ejecución…');
    await flushDetail('run-1', DETAIL_1);
    expect(text(heading())).toBe(NAME);
    expect(button('Reintentar carga de la ejecución')).toBeNull();
  });

  it('excludes the viewed run from the medians', async () => {
    await render(HISTORY, '/historial/run-1');
    await flushDetail('run-1', DETAIL_1);

    // Medians of run-2 and run-3 only: (2000 + 4000) / 2 and (1000 + 1000) / 2.
    expect(barText(row('Generar código'))).toBe('De 0 ms a 500 ms; mediana 3.0 s de 2 corridas anteriores');
    expect(barText(row('Code review'))).toBe('De 500 ms a 800 ms; mediana 1.0 s de 2 corridas anteriores');
  });

  it('leaves the workbench prompt and an in-progress run untouched while viewing a saved run', async () => {
    await render(HISTORY, '/');
    prompt()!.value = PROMPT;
    prompt()!.dispatchEvent(new Event('input'));
    await settle();
    await clickAndSettle(button('Ejecutar pipeline'));
    server.send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
    server.send('step_chunk', { stepIndex: 0, chunk: 'record ' });
    await settle();
    const signal = server.lastSignal;

    // The table stays usable during the run: its rows are links to the detail route.
    await go('/historial');
    expect(rowLinks().every((a) => a.getAttribute('href')?.startsWith('/historial/'))).toBe(true);
    await clickAndSettle(rowLinks()[0]);
    await flushDetail('run-1', DETAIL_1);
    expect(text(heading())).toBe(NAME);
    expect(outputOf('Generar código')).toBe('class CuitValidator {}');
    // While the workbench is running, its specification cannot be replaced.
    expect(button('Usar esta especificación')?.disabled).toBe(true);

    // The stream keeps going while the detail page is shown.
    expect(signal.aborted).toBe(false);
    server.send('step_chunk', { stepIndex: 0, chunk: 'Money() {}' });
    await settle();

    await go('/');
    expect(prompt()!.value).toBe(PROMPT);
    expect(button('Cancelar')).not.toBeNull();
    // S10: the workbench's stages are sections of the column, not the waterfall rows.
    const running = Array.from(root.querySelectorAll('main li.stage')).find((li) => text(li.querySelector('h3')).includes('Generar código'))!;
    expect(text(running)).toContain('ejecutando');
    expect(outputOf('Generar código')).toBe('record Money() {}');
    expect(text(root)).not.toContain('Inspeccionando corrida guardada');

    server.close();
    await settle();
    http.expectOne('/api/runs').flush(HISTORY);
    await settle();
    expect(prompt()!.value).toBe(PROMPT);
  });

  it('"Usar esta especificación" copies the saved prompt and target into the workbench without running', async () => {
    await render(HISTORY, '/historial/run-9');
    await flushDetail('run-9', AGENT_DETAIL);

    await clickAndSettle(button('Usar esta especificación'));

    expect(router.url).toBe('/');
    expect(button('Agente')?.getAttribute('aria-pressed')).toBe('true');
    expect(root.querySelector<HTMLSelectElement>('#target-select')!.value).toBe('code-generator');
    expect(prompt()!.value).toBe('Crea un record Money inmutable');
    expect(server.calls).toHaveLength(0);
    expect(button('Cancelar')).toBeNull();
  });
});
