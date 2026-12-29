import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * T6 (S7, S8): the top bar is navigation only and identical on every page; the mode switch and the
 * model picker live in the "Especificación" column (disabled with a `title` while a run is active);
 * the text diet removes helper copy while every accessible name, state and behavior stays.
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

function summary(id: string, createdAt: string) {
  return {
    id,
    pipelineId: 'code-dev-pipeline',
    pipelineName: 'Pipeline de Desarrollo',
    model: 'llama3.2:3b',
    status: 'COMPLETED',
    totalDurationMs: 800,
    stepCount: 2,
    createdAt,
    steps: [
      { stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', status: 'COMPLETED', durationMs: 500 },
      { stepIndex: 1, stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review', status: 'COMPLETED', durationMs: 300 },
    ],
  };
}
const HISTORY = [summary('run-1', '2026-01-10T12:00:00Z'), summary('run-2', '2026-01-09T12:00:00Z')];

const DETAIL = {
  ...HISTORY[0],
  originalInput: 'Implementa un CuitValidator',
  errorMessage: null,
  steps: [
    {
      stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', model: 'llama3.2:3b',
      output: 'class CuitValidator {}\nline 2', durationMs: 500, status: 'COMPLETED', errorMessage: null,
    },
    {
      stepIndex: 1, stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review', model: 'llama3.2:3b',
      output: null, durationMs: 300, status: 'COMPLETED', errorMessage: null,
    },
  ],
};
const FAILED_DETAIL = {
  ...DETAIL,
  id: 'run-3',
  status: 'FAILED',
  steps: [
    { ...DETAIL.steps[0], output: '', status: 'FAILED', errorMessage: 'Ollama no respondió' },
    { ...DETAIL.steps[1], output: null, status: 'PENDING', durationMs: null },
  ],
};
const PROMPT = 'Crea un record Money inmutable';

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('T6: navigation bar, specification column and text diet (S7, S8)', () => {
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

  async function render(url = '/', detail?: object): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await router.navigateByUrl(url);
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush(HISTORY);
    await settle();
    if (detail) {
      http.expectOne(`/api/runs/${(detail as { id: string }).id}`).flush(detail);
      await settle();
    }
  }

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  const bar = () => root.querySelector<HTMLElement>('header')!;
  const navLink = (name: string) =>
    Array.from(bar().querySelectorAll<HTMLAnchorElement>('nav a')).find((a) => text(a) === name)!;
  const form = () => root.querySelector<HTMLFormElement>('form')!;
  const prompt = () => root.querySelector<HTMLTextAreaElement>('#prompt-input')!;
  const modeGroup = () => form().querySelector<HTMLElement>('[role="group"]')!;
  const modelSelect = () => form().querySelector<HTMLSelectElement>('#model-select')!;
  const targetSelect = () => form().querySelector<HTMLSelectElement>('#target-select')!;
  const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  async function startRun(): Promise<void> {
    prompt().value = PROMPT;
    prompt().dispatchEvent(new Event('input'));
    await settle();
    button('Ejecutar pipeline')!.click();
    await settle();
    server.send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
    await settle();
  }

  describe('top bar', () => {
    it('is navigation only: brand, three real links and the theme toggle', async () => {
      await render();

      expect(
        Array.from(bar().querySelectorAll('a, button')).map((el) => el.getAttribute('aria-label') ?? text(el)),
      ).toEqual(['Workbench', 'Historial', 'Observatorio', 'Cambiar a tema claro']);
      expect(text(bar().querySelector('.brand'))).toBe('Orkestra');
      expect(['Workbench', 'Historial', 'Observatorio'].map((n) => navLink(n).getAttribute('href'))).toEqual([
        '/',
        '/historial',
        '/observatorio',
      ]);
      expect(bar().querySelector('nav')!.getAttribute('aria-label')).toBe('Principal');
      expect(button('Cambiar a tema claro')).not.toBeNull();
      expect(bar().querySelector('svg[aria-hidden="true"]')).not.toBeNull();
    });

    it('has no mode switch, model select, run-lock note or history count', async () => {
      await render();

      expect(bar().querySelector('select')).toBeNull();
      expect(bar().querySelector('[role="group"]')).toBeNull();
      expect(Array.from(bar().querySelectorAll('button')).map((b) => b.getAttribute('aria-label'))).toEqual([
        'Cambiar a tema claro',
      ]);
      expect(text(bar())).not.toContain('Modelo');
      expect(text(bar())).not.toContain('Selectores bloqueados');
      expect(bar().querySelector('a[href="/historial"]')!.getAttribute('aria-label')).toBeNull();
      expect(text(navLink('Historial'))).toBe('Historial');
    });

    it('is identical on every page', async () => {
      await render('/');
      const onWorkbench = bar().innerHTML.replace(/\s*aria-current="[^"]*"/g, '').replace(/ class="[^"]*"/g, '');
      await go('/historial');
      const onHistory = bar().innerHTML.replace(/\s*aria-current="[^"]*"/g, '').replace(/ class="[^"]*"/g, '');
      expect(onHistory).toBe(onWorkbench);
    });

    it('marks the current page with aria-current on /, /historial, /historial/:id, /observatorio and the wildcard', async () => {
      await render('/');
      const current = () =>
        ['Workbench', 'Historial', 'Observatorio'].map((n) => navLink(n).getAttribute('aria-current'));
      expect(current()).toEqual(['page', null, null]);

      await go('/historial');
      expect(current()).toEqual([null, 'page', null]);

      await go('/historial/run-1');
      http.expectOne('/api/runs/run-1').flush(DETAIL);
      await settle();
      expect(current()).toEqual([null, 'true', null]);

      await go('/no-existe');
      expect(router.url).toBe('/');
      expect(current()).toEqual(['page', null, null]);

      // T4: /observatorio is a real route now (it no longer falls through the wildcard).
      await go('/observatorio');
      expect(router.url).toBe('/observatorio');
      expect(current()).toEqual([null, null, 'page']);

      // Unknown paths still fall back to the workbench.
      await go('/otra-pagina-inexistente');
      expect(router.url).toBe('/');
      expect(current()).toEqual(['page', null, null]);
    });

    it('navigates with the real links', async () => {
      await render('/');
      navLink('Historial').click();
      await settle();
      expect(router.url).toBe('/historial');
      navLink('Workbench').click();
      await settle();
      expect(router.url).toBe('/');
    });
  });

  describe('specification column', () => {
    it('holds the prompt, then the mode tabs, model, target and run button on one controls line, then the examples', async () => {
      await render();

      const mode = modeGroup();
      expect(mode.getAttribute('aria-label') ?? text(root.querySelector(`#${mode.getAttribute('aria-labelledby')}`))).toBe(
        'Modo de ejecución',
      );
      expect(Array.from(mode.querySelectorAll('button')).map(text)).toEqual(['Pipeline', 'Agente']);
      expect(mode.querySelector('button')!.getAttribute('aria-pressed')).toBe('true');
      expect(modelSelect().value).toBe('llama3.2:3b');
      const examples = form().querySelector('ul')!;
      const run = button('Ejecutar pipeline')!;
      const order = [prompt(), mode, modelSelect(), targetSelect(), run, examples];
      for (let i = 0; i < order.length - 1; i++) {
        expect(follows(order[i], order[i + 1])).toBe(true);
      }
      expect(order.every((el) => form().contains(el))).toBe(true);
      const controls = form().querySelector('.controls')!;
      expect([mode, modelSelect(), targetSelect(), run].every((el) => controls.contains(el))).toBe(true);
    });

    it('keeps the accessible names as visually hidden labels', async () => {
      await render();

      for (const [id, name] of [
        ['model-select', 'Modelo'],
        ['target-select', 'Pipeline'],
        ['prompt-input', 'Especificación'],
      ]) {
        const label = form().querySelector<HTMLLabelElement>(`label[for="${id}"]`)!;
        expect(label.classList.contains('visually-hidden')).toBe(true);
        expect(text(label)).toContain(name);
      }
    });

    it('changes mode and model through the store as before', async () => {
      await render();

      button('Agente')!.click();
      await settle();
      expect(button('Agente')!.getAttribute('aria-pressed')).toBe('true');
      expect(targetSelect().querySelector('option')!.textContent).toContain('Generador de código');
      modelSelect().value = 'qwen2.5:7b';
      modelSelect().dispatchEvent(new Event('change'));
      await settle();
      expect(modelSelect().value).toBe('qwen2.5:7b');
    });

    it('disables the controls with the reason in a title while running, without a visible note', async () => {
      await render();
      expect(modelSelect().getAttribute('title')).toBeNull();
      await startRun();

      const reason = 'Bloqueado durante la corrida';
      const locked: HTMLElement[] = [
        ...Array.from(modeGroup().querySelectorAll('button')),
        modelSelect(),
        targetSelect(),
        prompt(),
      ];
      for (const el of locked) {
        expect((el as HTMLButtonElement).disabled).toBe(true);
        expect(el.getAttribute('title')).toBe(reason);
      }
      expect(text(root)).not.toContain('Selectores bloqueados');
      expect(button('Cancelar')).not.toBeNull();
      // S10: the run line replaces the progress bar.
      expect(root.querySelector('progress')).toBeNull();
      expect(text(root.querySelector('main .run-title'))).toMatch(/^Ejecutando/);
    });
  });

  describe('text diet', () => {
    it('drops the shortcut hint and marks the selected example by style only', async () => {
      await render();

      const visible = (el: Element) => {
        const clone = el.cloneNode(true) as Element;
        clone.querySelectorAll('.visually-hidden, [aria-live]').forEach((n) => n.remove());
        return text(clone);
      };
      expect(visible(root)).not.toContain('Ctrl + Enter ejecuta');
      expect(visible(root)).not.toContain('eje compartido');

      const item = form().querySelector<HTMLButtonElement>('ul button')!;
      const label = text(item);
      item.click();
      await settle();
      const selected = form().querySelector<HTMLButtonElement>('ul button[aria-current="true"]')!;
      expect(text(selected)).toBe(label);
      expect(visible(form())).not.toContain('cargado');
    });

    it('shows no description or helper text under the workbench title and keeps its h1', async () => {
      await render();

      const h1 = root.querySelector<HTMLElement>('main h1')!;
      expect(h1.id).toBe('workbench-heading');
      expect(h1.getAttribute('tabindex')).toBe('-1');
      expect(h1.closest('.visually-hidden')).not.toBeNull();
    });
  });

  describe('stage output and saved run', () => {
    it('drops the banner and keeps the summary row on the saved run page', async () => {
      await render('/historial/run-1', DETAIL);

      expect(text(root)).not.toContain('Inspeccionando corrida guardada');
      expect(root.querySelector('.history-banner')).toBeNull();
      expect(Array.from(root.querySelectorAll('main dl.run-summary dt')).map(text)).toEqual(['Estado', 'Total', 'Modelo', 'Fecha']);
      expect(root.querySelector('main h1')!.id).toBe('run-detail-heading');
    });

    it('keeps stage name, duration, status and Copiar visible and moves agent id and line count to a title', async () => {
      await render('/historial/run-1', DETAIL);

      const header = root.querySelector<HTMLElement>('article .output-header')!;
      expect(text(header)).toContain('Generar código');
      expect(text(header)).toContain('500 ms');
      expect(text(header)).toContain('Completado');
      expect(text(header)).toContain('Copiar');
      expect(text(header)).not.toContain('code-generator');
      expect(text(header)).not.toContain('líneas');
      const title = header.querySelector('[title]')!.getAttribute('title')!;
      expect(title).toContain('code-generator');
      expect(title).toContain('2 líneas');
    });

    it('says "Sin salida" for a stage that finished with no output and for one that failed', async () => {
      await render('/historial/run-1', DETAIL);
      root.querySelectorAll<HTMLButtonElement>('ol[aria-label="Etapas del pipeline"] button')[1].click();
      await settle();
      const idle = root.querySelector('article .step-idle')!;
      expect(text(idle)).toBe('Sin salida');
      expect(text(root)).not.toContain('Etapa lista');

      await go('/historial/run-3');
      http.expectOne('/api/runs/run-3').flush(FAILED_DETAIL);
      await settle();
      expect(text(root.querySelector('article .step-idle'))).toBe('Sin salida');
      expect(text(root.querySelector('article .step-error'))).toBe('Ollama no respondió');
      expect(text(root)).not.toContain('Etapa lista');
    });

    it('says "en espera" for a pending stage in a live run, with no output block to disclose', async () => {
      await render('/');
      await startRun();

      const pending = root.querySelectorAll<HTMLElement>('main ol[aria-label="Etapas del pipeline"] > li.stage')[1];
      expect(text(pending.querySelector('.st-word'))).toBe('en espera');
      expect(pending.querySelector('h3 button')).toBeNull();
      expect(pending.querySelector('.out')).toBeNull();
      expect(text(root)).not.toContain('Etapa lista');
    });
  });

  describe('historial', () => {
    it('reads "<pipeline> · <count>" in the group header, with the stages in a title, and a bare count in the toolbar', async () => {
      await render('/historial');

      const header = root.querySelector<HTMLElement>('tr.group-row th')!;
      expect(text(header)).toBe('Pipeline de Desarrollo · 2');
      expect(header.querySelector('[title]')!.getAttribute('title')).toBe('Generar código → Code review');
      expect(text(header)).not.toContain('llama3.2:3b');
      expect(text(root.querySelector('.run-count'))).toBe('2');
      expect(text(root.querySelector('.panel-h'))).not.toContain('corridas');
    });
  });
});
