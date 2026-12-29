import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { CLOCK } from './core/utils/clock';

/**
 * One name per target (S6 follow-up, L14): the composer select shows the catalog display name,
 * and saved runs are labelled with the current catalog name of their id, so runs persisted under
 * an older name read the same as new ones. An id no longer in the catalog keeps its stored name.
 */

const NEW_NAME = 'Código → Tests → Review';
const OLD_NAME = 'Pipeline de Desarrollo (Código → Tests → Review)';

const PIPELINES = [
  {
    id: 'code-dev-pipeline',
    displayName: NEW_NAME,
    description: 'Genera código, tests y review.',
    steps: [{ stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' }],
  },
];
const AGENTS = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };

function run(id: string, pipelineId: string, pipelineName: string, createdAt: string) {
  return {
    id,
    pipelineId,
    pipelineName,
    model: 'llama3.2:3b',
    status: 'COMPLETED',
    totalDurationMs: 2000,
    stepCount: 1,
    createdAt,
    steps: [{ stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', status: 'COMPLETED', durationMs: 2000 }],
  };
}
const NEW_RUN = run('run-new', 'code-dev-pipeline', NEW_NAME, '2026-01-11T12:00:00Z');
const OLD_RUN = run('run-old', 'code-dev-pipeline', OLD_NAME, '2026-01-10T12:00:00Z');
const OLD_AGENT_RUN = run('run-agent', 'agent:code-generator', 'Generador (nombre viejo)', '2026-01-09T12:00:00Z');
const UNKNOWN_RUN = run('run-gone', 'removed-pipeline', 'Pipeline retirado', '2026-01-08T12:00:00Z');

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Catalog display names (S6, L14)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;

  beforeEach(async () => {
    vi.stubGlobal('fetch', new SseServerStub().fetch);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
        { provide: CLOCK, useValue: () => Date.parse('2026-01-12T12:00:00Z') },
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

  /** Renders, then opens the history page, where the table lives (S1). */
  async function renderHistory(runs: unknown[]): Promise<void> {
    await render(runs);
    await goTo('/historial');
  }

  const history = () => root.querySelector<HTMLElement>('[aria-label="Historial de ejecuciones"]')!;
  const groupLabels = () => Array.from(history().querySelectorAll('tbody th[scope="rowgroup"]')).map(text);
  // S2: the row headers are links to each run's page.
  const openers = () => Array.from(history().querySelectorAll<HTMLAnchorElement>('tbody th[scope="row"] a'));

  it('shows the catalog display name in the composer select, under the "Pipeline" label', async () => {
    await render([]);

    const select = root.querySelector<HTMLSelectElement>('#target-select')!;
    expect(Array.from(select.options).map((o) => text(o))).toEqual([NEW_NAME]);
    expect(text(root.querySelector('label[for="target-select"]'))).toBe('Pipeline');
  });

  it('labels an old run with the current catalog name of its id, so it groups with new runs', async () => {
    await renderHistory([NEW_RUN, OLD_RUN]);

    expect(groupLabels()).toEqual([`${NEW_NAME} · llama3.2:3b`]);
    expect(openers().map(text).every((t) => t.startsWith(`${NEW_NAME} · `))).toBe(true);
    expect(text(history())).not.toContain(OLD_NAME);
  });

  it('resolves agent runs by agent id and keeps the stored name for an id not in the catalog', async () => {
    await renderHistory([OLD_AGENT_RUN, UNKNOWN_RUN]);

    expect(groupLabels()).toEqual(['Generador de código · llama3.2:3b', 'Pipeline retirado · llama3.2:3b']);
    const [agent, unknown] = openers().map(text);
    expect(agent.startsWith('Generador de código · ')).toBe(true);
    expect(unknown.startsWith('Pipeline retirado · ')).toBe(true);
  });

  it('names an opened old run with the current catalog name in the title and the announcement', async () => {
    await renderHistory([OLD_RUN]);

    openers()[0].click();
    await settle();
    http.expectOne('/api/runs/run-old').flush({
      id: 'run-old',
      pipelineId: 'code-dev-pipeline',
      pipelineName: OLD_NAME,
      originalInput: 'Implementa un CuitValidator',
      model: 'llama3.2:3b',
      status: 'COMPLETED',
      totalDurationMs: 2000,
      errorMessage: null,
      createdAt: '2026-01-10T12:00:00Z',
      steps: [
        {
          stepIndex: 0,
          stepId: 'generate-code',
          agentId: 'code-generator',
          displayName: 'Generar código',
          model: 'llama3.2:3b',
          output: 'class A {}',
          durationMs: 2000,
          status: 'COMPLETED',
          errorMessage: null,
        },
      ],
    });
    await settle();
    await wait(60); // the live region is cleared, then filled 40 ms later
    fixture.detectChanges();

    expect(TestBed.inject(Title).getTitle()).toBe(`${NEW_NAME} — Historial | Orkestra`);
    expect(text(root.querySelector('[aria-live="polite"]'))).toBe(`Corrida cargada: ${NEW_NAME}.`);
  });
});
