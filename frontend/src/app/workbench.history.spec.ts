import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';

/**
 * History as a table (S1, S2, design 03): a captioned table with column headers, one column per
 * stage position with its duration in ms (or a marked "—" when not available), status as icon +
 * word, model, date and total; each row opens the saved run; loading, empty and error states.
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
      providers: [provideHttpClient(), provideHttpClientTesting()],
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

  async function renderCatalog(): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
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
  const bodyRows = () => Array.from(table()!.querySelectorAll<HTMLTableRowElement>('tbody tr'));
  const openers = () => Array.from(panel().querySelectorAll<HTMLButtonElement>('tbody th[scope="row"] button'));
  /** Cells of a body row keyed by their column header text. */
  function cellsByHeader(row: HTMLTableRowElement): Record<string, Element> {
    const names = headers().map(text);
    return Object.fromEntries(Array.from(row.cells).map((cell, i) => [names[i], cell]));
  }

  it('renders the saved runs as a captioned table with scoped headers and per-stage ms cells', async () => {
    await render([PIPELINE_RUN, AGENT_RUN, LEGACY_RUN]);

    expect(panel().querySelector('ul')).toBeNull();
    expect(text(table()!.querySelector('caption'))).toContain('Corridas guardadas');
    expect(headers().map(text)).toEqual(['Objetivo · modelo', 'Estado', 'Etapa 1', 'Etapa 2', 'Total', 'Fecha']);
    expect(headers().every((th) => th.getAttribute('scope') === 'col')).toBe(true);
    expect(headers().slice(2, 5).every((th) => th.classList.contains('num'))).toBe(true);
    expect(bodyRows()).toHaveLength(3);
    expect(bodyRows().every((tr) => tr.cells[0].tagName === 'TH' && tr.cells[0].getAttribute('scope') === 'row')).toBe(true);

    const [pipeline, agent, legacy] = bodyRows().map(cellsByHeader);

    // Objective and model, status as icon + word, ms with units, date.
    expect(text(pipeline['Objetivo · modelo'])).toBe('Pipeline de Desarrollo llama3.2:3b');
    expect(text(pipeline['Estado'])).toBe('Completado');
    expect(pipeline['Estado'].querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(text(pipeline['Etapa 1'])).toBe('8 102 ms Generar código');
    expect(text(pipeline['Etapa 2'])).toBe('4 243 ms Code review');
    expect(text(pipeline['Total'])).toBe('12 345 ms 12.35 s');
    // The stage name is read with the value (the header only says the position) but kept compact on screen.
    expect(text(pipeline['Etapa 1'].querySelector('.visually-hidden'))).toBe('Generar código');
    expect(pipeline['Fecha'].querySelector('time')?.getAttribute('datetime')).toBe('2026-01-11T12:00:00Z');
    expect(pipeline['Fecha'].querySelector('time')?.getAttribute('title')).toMatch(/2026|11/);
    expect(text(pipeline['Fecha'])).not.toBe('');
    for (const name of ['Etapa 1', 'Etapa 2', 'Total']) {
      expect(pipeline[name].classList.contains('num')).toBe(true);
    }

    // A run with fewer / different stages: the missing cell is a marked "—", never a number.
    expect(text(agent['Estado'])).toBe('Error');
    expect(agent['Estado'].querySelector('svg[aria-hidden="true"]')).toBeTruthy();
    expect(text(agent['Etapa 1'])).toBe('862 ms Generador de código · Error');
    // A stage that did not complete shows its status word on screen.
    expect(text(agent['Etapa 1'].querySelector('.sub:not(.visually-hidden)'))).toBe('Generador de código · Error');
    expect(text(agent['Etapa 1'].querySelector('.sub .visually-hidden'))).toBe('Generador de código ·');
    expect(text(agent['Etapa 2'])).toBe('— No disponible');
    expect(agent['Etapa 2'].querySelector('[aria-hidden="true"]')?.textContent).toBe('—');
    expect(text(agent['Total'])).toBe('862 ms');

    // A summary without the breakdown shows every stage as not available.
    expect(text(legacy['Estado'])).toBe('Cancelado');
    expect(text(legacy['Etapa 1'])).toBe('— No disponible');
    expect(text(legacy['Etapa 2'])).toBe('— No disponible');
    expect(text(legacy['Total'])).toBe('400 ms');
  });

  it('puts the table in a labelled, focusable scroll region with a horizontal-scroll hint', async () => {
    await render([PIPELINE_RUN]);

    const region = table()!.closest('[role="region"]')!;
    expect(region).toBeTruthy();
    expect(region.getAttribute('tabindex')).toBe('0');
    const labelId = region.getAttribute('aria-labelledby')!;
    expect(text(root.querySelector(`#${labelId}`))).toBe('Historial');
    const hint = root.querySelector(`#${region.getAttribute('aria-describedby')}`);
    expect(text(hint)).toBe('La tabla se desplaza horizontalmente: etapas, total y fecha a la derecha.');
    expect(text(panel())).toContain('1 corrida');
    expect(button('Actualizar historial de ejecuciones')).not.toBeNull();
  });

  it('opens a saved run from its row, marks it current and keeps "Nueva ejecución"', async () => {
    await render([PIPELINE_RUN, AGENT_RUN]);
    expect(openers().map((b) => b.type)).toEqual(['button', 'button']);
    expect(openers().every((b) => b.getAttribute('aria-current') === null)).toBe(true);

    // Clicking anywhere on the row opens the run (the button is the keyboard path).
    (bodyRows()[1].cells[3] as HTMLElement).click();
    await settle();
    http.expectOne('/api/runs/run-1').flush(DETAIL);
    await settle();

    expect(openers()[1].getAttribute('aria-current')).toBe('true');
    expect(openers()[0].getAttribute('aria-current')).toBeNull();
    expect(bodyRows()[1].classList.contains('selected')).toBe(true);
    expect(text(root)).toContain('Inspeccionando corrida guardada en H2');

    // The keyboard path: the row-header button opens the other run.
    openers()[0].focus();
    expect(document.activeElement).toBe(openers()[0]);
    openers()[0].click();
    await settle();
    http.expectOne('/api/runs/run-2').flush({ ...DETAIL, id: 'run-2', pipelineName: 'Pipeline de Desarrollo' });
    await settle();
    expect(openers()[0].getAttribute('aria-current')).toBe('true');
    expect(openers()[1].getAttribute('aria-current')).toBeNull();

    expect(button('Nueva ejecución')).not.toBeNull();
    button('Nueva ejecución')!.click();
    await settle();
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
