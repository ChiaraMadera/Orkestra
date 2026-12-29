import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * History on its own page (S1) and navigation accessibility (S3): `/` is the workbench without the
 * history table, `/historial` hosts the table, the top bar links to it with the run count and the
 * last run's status, a saved run shows a "Guardada · Ver en historial" notice, each route sets the
 * document title and moves focus to its heading, and the workbench state survives navigation.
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
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };

const OLD_RUN = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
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
const OLD_DETAIL = {
  ...OLD_RUN,
  originalInput: 'Implementa un CuitValidator',
  errorMessage: null,
  steps: [
    {
      stepIndex: 0,
      stepId: 'generate-code',
      agentId: 'code-generator',
      displayName: 'Generar código',
      model: 'qwen2.5:7b',
      output: 'class CuitValidator {}',
      durationMs: 800,
      status: 'FAILED',
      errorMessage: null,
    },
  ],
};
const PROMPT = 'Crea un record Money inmutable';

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Routes: workbench and history page (S1, S3)', () => {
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

  async function render(runs: unknown[] = [OLD_RUN], url = '/'): Promise<void> {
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

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  function link(name: string): HTMLAnchorElement | null {
    const links = Array.from(root.querySelectorAll<HTMLAnchorElement>('a'));
    return links.find((a) => (a.getAttribute('aria-label') ?? text(a)) === name) ?? null;
  }

  const history = () => root.querySelector<HTMLElement>('[aria-label="Historial de ejecuciones"]');
  // S2: the row headers are links to each run's page.
  const openers = () => Array.from(history()?.querySelectorAll<HTMLAnchorElement>('tbody th[scope="row"] a') ?? []);
  const prompt = () => root.querySelector<HTMLTextAreaElement>('#prompt-input');
  const heading = () => root.querySelector<HTMLElement>('main h1');
  const topbarLink = () => root.querySelector<HTMLAnchorElement>('header a[href="/historial"]');
  const notice = () => root.querySelector<HTMLElement>('.saved-notice');
  const announcement = () => text(root.querySelector('[aria-live="polite"]'));

  async function typePrompt(value: string): Promise<void> {
    prompt()!.value = value;
    prompt()!.dispatchEvent(new Event('input'));
    await settle();
  }

  async function completeSavedRun(): Promise<void> {
    await typePrompt(PROMPT);
    await clickAndSettle(button('Ejecutar pipeline'));
    server.send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
    server.send('pipeline_completed', {
      result: {
        pipelineId: 'code-dev-pipeline',
        pipelineName: 'Pipeline de Desarrollo',
        status: 'COMPLETED',
        totalDurationMs: 2500,
        steps: [],
        errorMessage: null,
      },
    });
    server.send('run_saved', { runId: 'run-42' });
    await settle();
    server.close();
    await settle();
  }

  describe('routes', () => {
    it('renders the workbench at / without the history table', async () => {
      await render();

      expect(router.url).toBe('/');
      expect(heading()?.id).toBe('workbench-heading');
      expect(text(heading())).toBe('Orquestador de pipelines');
      expect(root.querySelector('form #prompt-input')).not.toBeNull();
      expect(root.querySelector('ol[aria-label="Etapas del pipeline"]')).not.toBeNull();
      expect(history()).toBeNull();
      expect(root.querySelector('table')).toBeNull();
    });

    it('renders the history page at /historial with the table, its heading and a way back', async () => {
      await render([NEW_RUN, OLD_RUN], '/historial');

      expect(text(heading())).toBe('Historial de ejecuciones');
      expect(heading()?.getAttribute('tabindex')).toBe('-1');
      expect(root.querySelector('main')!.contains(history())).toBe(true);
      expect(openers()).toHaveLength(2);
      expect(button('Actualizar historial de ejecuciones')).not.toBeNull();
      // The workbench is not on this page.
      expect(prompt()).toBeNull();
      expect(root.querySelector('ol[aria-label="Etapas del pipeline"]')).toBeNull();

      const back = link('Volver al área de trabajo')!;
      expect(back).not.toBeNull();
      expect(back.getAttribute('href')).toBe('/');
      await clickAndSettle(back);
      expect(router.url).toBe('/');
      expect(heading()?.id).toBe('workbench-heading');
    });

    it('shows a single visible "Historial…" heading on /historial, with the toolbar in its row and a named table region', async () => {
      await render([NEW_RUN, OLD_RUN], '/historial');

      const hidden = (el: Element) => !!el.closest('.visually-hidden');
      const headings = Array.from(root.querySelectorAll<HTMLElement>('h1, h2, h3, h4, h5, h6'));
      const visible = headings.filter((h) => !hidden(h));
      expect(visible).toHaveLength(1);
      expect(text(visible[0])).toMatch(/^Historial/);
      expect(visible[0]).toBe(heading());
      // A valid outline: the page's only heading is its h1 (no orphan or skipped levels).
      expect(headings.map((h) => h.tagName)).toEqual(['H1']);

      // The run count and "Actualizar" sit in the title's row.
      const titleRow = heading()!.parentElement!;
      expect(titleRow.contains(button('Actualizar historial de ejecuciones'))).toBe(true);
      expect(text(titleRow.querySelector('.run-count'))).toBe('2');

      // The table's scroll region keeps an accessible name.
      const region = root.querySelector('table')!.closest('[role="region"]')!;
      const labelIds = (region.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
      const name = labelIds.map((id) => text(root.querySelector(`#${id}`))).join(' ') || region.getAttribute('aria-label') || '';
      expect(name).toMatch(/^Historial/);
    });

    it('redirects an unknown path to the workbench', async () => {
      await render([], '/no-existe');

      expect(router.url).toBe('/');
      expect(heading()?.id).toBe('workbench-heading');
    });
  });

  describe('top bar access', () => {
    const lastStatus = () => text(root.querySelector('tbody tr.run-row td:nth-child(2)'));

    it('links to /historial; the run count and the last run status as icon and word live on the history page', async () => {
      await render([NEW_RUN, OLD_RUN]);

      const access = topbarLink()!;
      expect(access).not.toBeNull();
      expect(text(access)).toBe('Historial');
      expect(access.getAttribute('aria-current')).toBeNull();

      await clickAndSettle(access);
      expect(router.url).toBe('/historial');
      expect(topbarLink()!.getAttribute('aria-current')).toBe('page');
      expect(topbarLink()!.classList.contains('active')).toBe(true);
      expect(text(root.querySelector('.run-count'))).toBe('2');
      expect(lastStatus()).toBe('Completado');
      expect(root.querySelector('tbody tr.run-row td:nth-child(2) svg[aria-hidden="true"]')).not.toBeNull();

      await go('/');
      expect(topbarLink()!.getAttribute('aria-current')).toBeNull();
    });

    it('shows the count as a bare number for one run, with its status', async () => {
      await render([OLD_RUN], '/historial');
      expect(text(topbarLink())).toBe('Historial');
      expect(text(root.querySelector('.run-count'))).toBe('1');
      expect(lastStatus()).toBe('Error');
    });

    it('shows no count and no status for an empty history', async () => {
      await render([], '/historial');
      expect(text(topbarLink())).toBe('Historial');
      expect(root.querySelector('.run-count')).toBeNull();
      expect(root.querySelector('tbody tr.run-row')).toBeNull();
      expect(root.querySelector('.history-state[data-state="empty"]')).not.toBeNull();
    });
  });

  describe('saved notice', () => {
    it('appears after a saved run, announces through the single live region and links to /historial', async () => {
      await render([OLD_RUN]);
      expect(notice()).toBeNull();

      await completeSavedRun();
      // Not before the history is refreshed with the saved run.
      expect(notice()).toBeNull();
      http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
      await settle();
      await wait(60);
      fixture.detectChanges();

      expect(notice()).not.toBeNull();
      expect(text(notice())).toContain('Guardada · Ver en historial');
      expect(notice()!.getAttribute('aria-live')).toBeNull();
      expect(notice()!.getAttribute('role')).toBeNull();
      expect(root.querySelectorAll('[aria-live]').length).toBe(1);
      expect(announcement()).toBe('Ejecución completada en 2.5 s. Guardada en el historial.');
      expect(text(topbarLink())).toBe('Historial');

      const toHistory = link('Ver en historial')!;
      expect(notice()!.contains(toHistory)).toBe(true);
      expect(toHistory.getAttribute('href')).toBe('/historial');
      await clickAndSettle(toHistory);
      expect(router.url).toBe('/historial');
      expect(openers()).toHaveLength(2);
    });

    it('can be dismissed and does not appear for a run that was not saved', async () => {
      await render([OLD_RUN]);
      await completeSavedRun();
      http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
      await settle();

      await clickAndSettle(button('Cerrar aviso de ejecución guardada'));
      expect(notice()).toBeNull();

      // A run that fails before being saved shows no notice.
      server.respondWithHttpError(500, { message: 'Ollama no está disponible' });
      await clickAndSettle(button('Ejecutar pipeline'));
      http.expectOne('/api/runs').flush([NEW_RUN, OLD_RUN]);
      await settle();
      expect(notice()).toBeNull();
    });
  });

  describe('navigation accessibility', () => {
    it('sets the document title per route', async () => {
      await render();
      expect(document.title).toBe('Pipelines Multi-Agente | Orkestra');

      await go('/historial');
      expect(document.title).toBe('Historial | Orkestra');

      await go('/');
      expect(document.title).toBe('Pipelines Multi-Agente | Orkestra');
    });

    it('moves focus to the page heading on navigation', async () => {
      await render();
      // The first load does not move focus.
      expect(document.activeElement).not.toBe(heading());

      await go('/historial');
      expect(text(heading())).toBe('Historial de ejecuciones');
      expect(document.activeElement).toBe(heading());

      await go('/');
      expect(heading()?.id).toBe('workbench-heading');
      expect(document.activeElement).toBe(heading());
    });

    it('keeps the skip link working on both routes', async () => {
      await render();
      for (const url of ['/', '/historial']) {
        await go(url);
        const skip = root.querySelector<HTMLAnchorElement>('a.skip-link')!;
        const id = skip.getAttribute('href')!.slice(1);
        const target = root.querySelector<HTMLElement>(`#${id}`)!;
        expect(target, url).toBe(heading());
        (document.activeElement as HTMLElement | null)?.blur();
        const click = new MouseEvent('click', { bubbles: true, cancelable: true });
        skip.dispatchEvent(click);
        await settle();
        expect(document.activeElement, url).toBe(target);
        expect(router.url, url).toBe(url);
      }
    });
  });

  describe('workbench state across routes', () => {
    it('keeps the prompt after going to /historial and back', async () => {
      await render();
      await typePrompt(PROMPT);

      await go('/historial');
      expect(prompt()).toBeNull();
      await go('/');
      expect(prompt()!.value).toBe(PROMPT);
    });

    it('opens a saved run from the history page on its own route and leaves the workbench prompt', async () => {
      await render([NEW_RUN, OLD_RUN]);
      await typePrompt(PROMPT);
      await go('/historial');

      await clickAndSettle(openers()[1]);
      http.expectOne('/api/runs/run-1').flush(OLD_DETAIL);
      await settle();

      // S2: the run has its own page; the workbench is not overwritten.
      expect(router.url).toBe('/historial/run-1');
      expect(root.querySelector('main dl.run-summary')).not.toBeNull();
      await go('/');
      expect(prompt()!.value).toBe(PROMPT);
      expect(text(root)).not.toContain('Inspeccionando corrida guardada');
    });

    it('shows a not-found state on the run route when a saved run cannot be loaded', async () => {
      await render([OLD_RUN], '/historial');

      await clickAndSettle(openers()[0]);
      http.expectOne('/api/runs/run-1').flush({ message: 'not found' }, { status: 404, statusText: 'Not Found' });
      await settle();

      expect(router.url).toBe('/historial/run-1');
      expect(text(heading())).toBe('Ejecución no encontrada');
      expect(Array.from(root.querySelectorAll('[role="alert"]')).map(text)).toEqual([]);
    });
  });
});
