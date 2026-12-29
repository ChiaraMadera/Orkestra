import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * History as a table (S1, S2, design 03; decluttered in S6): a captioned table with column headers,
 * runs grouped under their target name, a stacked bar with each stage's share (durations in the
 * accessible text, or a marked "—" when not available), status as icon + word, date, model only
 * when it differs, and the total in seconds; each row links to the saved run's page; loading, empty
 * and error states. The table lives on its own page, `/historial` (S1); an opened run shows on
 * `/historial/:id` (S2).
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

const PIPELINE_RUN = {
  id: 'run-2',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 12345,
  stepCount: 2,
  createdAt: '2026-01-11T12:00:00Z',
  steps: [
    { stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', status: 'COMPLETED', durationMs: 8102 },
    { stepIndex: 1, stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review', status: 'COMPLETED', durationMs: 4243 },
  ],
};
/** Agent run: a single, different stage. */
const AGENT_RUN = {
  id: 'run-1',
  pipelineId: 'agent:code-generator',
  pipelineName: 'Generador de código',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 862,
  stepCount: 1,
  createdAt: '2026-01-10T12:00:00Z',
  steps: [
    { stepIndex: 0, stepId: 'code-generator', agentId: 'code-generator', displayName: 'Generador de código', status: 'FAILED', durationMs: 862 },
  ],
};
/** Older response without the per-step breakdown. */
const LEGACY_RUN = {
  id: 'run-0',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline antiguo',
  model: 'llama3.2:3b',
  status: 'CANCELLED',
  totalDurationMs: 400,
  stepCount: 2,
  createdAt: '2026-01-09T12:00:00Z',
};

const DETAIL = {
  id: 'run-1',
  pipelineId: 'agent:code-generator',
  pipelineName: 'Generador de código',
  originalInput: 'Implementa un CuitValidator',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 862,
  errorMessage: 'Ollama timeout',
  createdAt: '2026-01-10T12:00:00Z',
  steps: [
    {
      stepIndex: 0,
      stepId: 'code-generator',
      agentId: 'code-generator',
      displayName: 'Generador de código',
      model: 'qwen2.5:7b',
      output: 'class CuitValidator {}',
      durationMs: 862,
      status: 'FAILED',
      errorMessage: 'Ollama timeout',
    },
  ],
};

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Workbench history table', () => {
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

  async function renderCatalog(): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    await goTo('/historial');
  }

  async function render(runs: unknown[]): Promise<void> {
    await renderCatalog();
    http.expectOne('/api/runs').flush(runs);
    await settle();
  }

  async function failRuns(): Promise<void> {
    http.expectOne('/api/runs').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
    await settle();
  }

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  const panel = () => root.querySelector<HTMLElement>('[aria-label="Historial de ejecuciones"]')!;
  const table = () => panel().querySelector('table');
  const headers = () => Array.from(table()!.querySelectorAll('thead th'));
  /** Run rows (S6: each group of runs also has a row-group header row naming its target). */
  const bodyRows = () =>
    Array.from(table()!.querySelectorAll<HTMLTableRowElement>('tbody tr')).filter((tr) => tr.querySelector('th[scope="row"]'));
  const groupLabels = () => Array.from(table()!.querySelectorAll('tbody th[scope="rowgroup"]')).map(text);
  const openers = () => Array.from(panel().querySelectorAll<HTMLAnchorElement>('tbody th[scope="row"] a'));
  /** Cells of a body row keyed by their column header text. */
  function cellsByHeader(row: HTMLTableRowElement): Record<string, Element> {
    const names = headers().map(text);
    return Object.fromEntries(Array.from(row.cells).map((cell, i) => [names[i], cell]));
  }

  it('renders the saved runs as a captioned table grouped by target, with per-stage durations in a stacked bar', async () => {
    await render([PIPELINE_RUN, AGENT_RUN, LEGACY_RUN]);

    expect(panel().querySelector('ul')).toBeNull();
    expect(text(table()!.querySelector('caption'))).toContain('Corridas guardadas');
    // S6: one compact stacked bar replaces the per-stage ms columns.
    expect(headers().map(text)).toEqual(['Fecha', 'Estado', 'Etapas', 'Total']);
    expect(headers().every((th) => th.getAttribute('scope') === 'col')).toBe(true);
    expect(headers()[3].classList.contains('num')).toBe(true);
    expect(bodyRows()).toHaveLength(3);
    expect(bodyRows().every((tr) => tr.cells[0].tagName === 'TH' && tr.cells[0].getAttribute('scope') === 'row')).toBe(true);
    // The target is named once per group, whatever the position of its runs, with the run count.
    expect(groupLabels()).toEqual([
      // A run stored under an older name is grouped (and labelled) with the current catalog name of its id.
      'Pipeline de Desarrollo · 2',
      'Generador de código · 1',
    ]);

    // Rows follow their group: the pipeline's two runs, then the agent's.
    const [pipeline, legacy, agent] = bodyRows().map(cellsByHeader);

    // Target and model stay in the row header's accessible text; status as icon + word; date; seconds.
    expect(text(pipeline['Fecha'])).toContain('Pipeline de Desarrollo');
    expect(text(pipeline['Fecha'])).toContain('llama3.2:3b');
    expect(text(pipeline['Estado'])).toBe('Completado');
    expect(pipeline['Estado'].querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    // The per-stage durations are read with the row (the bar itself is hidden from assistive technology).
    expect(pipeline['Etapas'].querySelector('.stack')?.getAttribute('aria-hidden')).toBe('true');
    expect(text(pipeline['Etapas'].querySelector('.visually-hidden'))).toBe('Generar código 8.1 s; Code review 4.2 s');
    expect(text(pipeline['Total'])).toBe('12.3 s');
    expect(pipeline['Fecha'].querySelector('time')?.getAttribute('datetime')).toBe('2026-01-11T12:00:00Z');
    expect(pipeline['Fecha'].querySelector('time')?.getAttribute('title')).toMatch(/2026|11/);
    expect(text(pipeline['Fecha'].querySelector('time'))).not.toBe('');
    expect(pipeline['Total'].classList.contains('num')).toBe(true);

    // A run with fewer / different stages: only its own stages, never an invented number.
    expect(text(agent['Estado'])).toBe('Error');
    expect(agent['Estado'].querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(agent['Etapas'].querySelectorAll('.seg')).toHaveLength(1);
    // A stage that did not complete carries its status (in the text and in the segment's tooltip).
    expect(text(agent['Etapas'].querySelector('.visually-hidden'))).toBe('Generador de código 862 ms (Error)');
    expect(agent['Etapas'].querySelector('.seg')?.getAttribute('title')).toBe('Generador de código · 862 ms · Error');
    expect(text(agent['Total'])).toBe('862 ms');

    // A summary without the breakdown shows the stages as not available.
    expect(text(legacy['Estado'])).toBe('Cancelado');
    expect(text(legacy['Etapas'])).toBe('— No disponible');
    expect(legacy['Etapas'].querySelector('[aria-hidden="true"]')?.textContent).toBe('—');
    expect(text(legacy['Total'])).toBe('400 ms');
  });

  it('groups alternating runs by target: one group per target, newest group first, runs newest first', async () => {
    const run = (id: string, pipelineId: string, pipelineName: string, createdAt: string) => ({
      ...PIPELINE_RUN,
      id,
      pipelineId,
      pipelineName,
      createdAt,
    });
    // Newest first, targets alternating A, B, A.
    await render([
      run('a-new', 'code-dev-pipeline', 'Pipeline de Desarrollo', '2026-01-12T12:00:00Z'),
      run('b-mid', 'agent:code-generator', 'Generador de código', '2026-01-11T12:00:00Z'),
      run('a-old', 'code-dev-pipeline', 'Pipeline de Desarrollo', '2026-01-10T12:00:00Z'),
    ]);

    expect(groupLabels()).toEqual(['Pipeline de Desarrollo · 2', 'Generador de código · 1']);
    expect(table()!.querySelectorAll('tbody')).toHaveLength(2);
    expect(openers().map((a) => a.getAttribute('href'))).toEqual([
      '/historial/a-new',
      '/historial/a-old',
      '/historial/b-mid',
    ]);
    const groups = Array.from(table()!.querySelectorAll('tbody'));
    expect(groups.map((g) => g.querySelectorAll('th[scope="row"]').length)).toEqual([2, 1]);
    expect(groups.every((g) => g.querySelectorAll('th[scope="rowgroup"]').length === 1)).toBe(true);
    expect(groups[0].querySelector('th[scope="rowgroup"] [title]')?.getAttribute('title')).toBe('Generar código → Code review');
  });

  it('puts the table in a labelled, focusable scroll region without the horizontal-scroll sentence', async () => {
    await render([PIPELINE_RUN]);

    const region = table()!.closest('[role="region"]')!;
    expect(region).toBeTruthy();
    expect(region.getAttribute('tabindex')).toBe('0');
    const labelId = region.getAttribute('aria-labelledby')!;
    // Named by the page's single title (S1 declutter: no second, repeated heading).
    expect(text(root.querySelector(`#${labelId}`))).toBe('Historial de ejecuciones');
    // S6: the sentence is gone; an overflowing table fades its edge instead.
    expect(region.getAttribute('aria-describedby')).toBeNull();
    expect(text(panel())).not.toContain('La tabla se desplaza horizontalmente');
    expect(text(panel().querySelector('.run-count'))).toBe('1');
    expect(button('Actualizar historial de ejecuciones')).not.toBeNull();
  });

  it('opens a saved run from its row on its own page and keeps the table untouched by viewing it', async () => {
    await render([PIPELINE_RUN, AGENT_RUN]);
    // S2: the row headers are real links to each run's page.
    expect(openers().map((a) => a.tagName)).toEqual(['A', 'A']);
    expect(openers().map((a) => a.getAttribute('href'))).toEqual(['/historial/run-2', '/historial/run-1']);
    expect(openers().every((b) => b.getAttribute('aria-current') === null)).toBe(true);

    // Clicking anywhere on the row opens the run (the link is the keyboard path).
    (bodyRows()[1].cells[3] as HTMLElement).click();
    await settle();
    http.expectOne('/api/runs/run-1').flush(DETAIL);
    await settle();

    expect(TestBed.inject(Router).url).toBe('/historial/run-1');
    expect(root.querySelector('main dl.run-summary')).not.toBeNull();
    // Viewing a saved run does not make it the workbench's current run.
    await goTo('/historial');
    expect(openers().every((b) => b.getAttribute('aria-current') === null)).toBe(true);
    expect(bodyRows().some((tr) => tr.classList.contains('selected'))).toBe(false);

    // The keyboard path: the row-header link opens the other run.
    openers()[0].focus();
    expect(document.activeElement).toBe(openers()[0]);
    openers()[0].click();
    await settle();
    http.expectOne('/api/runs/run-2').flush({ ...DETAIL, id: 'run-2', pipelineName: 'Pipeline de Desarrollo' });
    await settle();
    expect(TestBed.inject(Router).url).toBe('/historial/run-2');

    // "Volver al historial" returns to the table.
    const back = Array.from(root.querySelectorAll<HTMLAnchorElement>('a')).find((a) => text(a) === 'Volver al historial')!;
    back.click();
    await settle();
    expect(TestBed.inject(Router).url).toBe('/historial');
    expect(openers()).toHaveLength(2);
    expect(openers().every((b) => b.getAttribute('aria-current') === null)).toBe(true);
  });

  it('shows a loading state, then the empty state when there are no saved runs', async () => {
    await renderCatalog();
    expect(text(panel())).toContain('Cargando historial');
    expect(text(panel())).not.toContain('Sin corridas guardadas');

    http.expectOne('/api/runs').flush([]);
    await settle();
    expect(text(panel())).toContain('Sin corridas guardadas');
    expect(text(panel())).not.toContain('Cargando historial');
    expect(text(panel())).not.toContain('No se pudo cargar el historial');
    expect(table()).toBeNull();
  });

  it('shows an error state with a retry when the history load fails, distinct from the empty state', async () => {
    await renderCatalog();
    await failRuns();

    expect(text(panel())).toContain('No se pudo cargar el historial');
    expect(text(panel())).not.toContain('Sin corridas guardadas');
    expect(table()).toBeNull();
    // No extra alert: the single live region and the catalog banner stay the only announcers.
    expect(root.querySelectorAll('[role="alert"]').length).toBe(0);
    const retry = button('Reintentar carga del historial')!;
    expect(retry).not.toBeNull();
    expect(text(retry)).toBe('Reintentar');

    // A failed retry keeps the error state.
    retry.click();
    await settle();
    expect(button('Reintentar carga del historial')?.disabled).toBe(true);
    await failRuns();
    expect(text(panel())).toContain('No se pudo cargar el historial');
    expect(button('Reintentar carga del historial')?.disabled).toBe(false);

    // A successful retry renders the table and clears the error.
    button('Reintentar carga del historial')!.click();
    await settle();
    http.expectOne('/api/runs').flush([PIPELINE_RUN]);
    await settle();
    expect(text(panel())).not.toContain('No se pudo cargar el historial');
    expect(button('Reintentar carga del historial')).toBeNull();
    expect(bodyRows()).toHaveLength(1);
  });

  it('keeps the table and notes the failure when a later refresh fails', async () => {
    await render([PIPELINE_RUN]);
    button('Actualizar historial de ejecuciones')!.click();
    await settle();
    await failRuns();

    expect(bodyRows()).toHaveLength(1);
    expect(text(panel())).toContain('No se pudo actualizar el historial; se muestra la última lista cargada.');
  });
});
