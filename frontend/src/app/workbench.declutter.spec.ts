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
 * Decluttered console (S6): the output panel only appears while a run is in progress or has
 * output, or when a saved run or a stage is selected; waterfall rows show name, bar and duration
 * (status only for running, failed and cancelled; the median on hover/focus and in accessible text);
 * the history shows seconds, a stacked per-stage bar and the target name once per group; the run
 * button carries the keyboard shortcut.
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
const PROMPT = 'Crea un record Money inmutable';

const AGENT_OF: Record<string, string> = { 'generate-code': 'code-generator', 'review-code': 'code-reviewer' };
function step(stepIndex: number, stepId: string, displayName: string, status: string, durationMs: number) {
  return { stepIndex, stepId, agentId: AGENT_OF[stepId] ?? stepId, displayName, status, durationMs };
}

const RUN_A = {
  id: 'run-a',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 12345,
  stepCount: 2,
  createdAt: '2026-01-11T12:00:00Z',
  steps: [step(0, 'generate-code', 'Generar código', 'COMPLETED', 8102), step(1, 'review-code', 'Code review', 'COMPLETED', 4243)],
};
const RUN_B = {
  id: 'run-b',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  model: 'qwen2.5:7b',
  status: 'COMPLETED',
  totalDurationMs: 56100,
  stepCount: 2,
  createdAt: '2026-01-10T12:00:00Z',
  steps: [step(0, 'generate-code', 'Generar código', 'COMPLETED', 30000), step(1, 'review-code', 'Code review', 'COMPLETED', 26100)],
};
const AGENT_RUN = {
  id: 'run-c',
  pipelineId: 'agent:code-generator',
  pipelineName: 'Generador de código',
  model: 'llama3.2:3b',
  status: 'FAILED',
  totalDurationMs: 862,
  stepCount: 1,
  createdAt: '2026-01-09T12:00:00Z',
  steps: [step(0, 'code-generator', 'Generador de código', 'FAILED', 862)],
};
const LEGACY_RUN = {
  id: 'run-d',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline antiguo',
  model: 'llama3.2:3b',
  status: 'CANCELLED',
  totalDurationMs: 400,
  stepCount: 2,
  createdAt: '2026-01-08T12:00:00Z',
};
const DETAIL_A = {
  id: 'run-a',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  originalInput: 'Implementa un CuitValidator',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 12345,
  errorMessage: null,
  createdAt: '2026-01-11T12:00:00Z',
  steps: [
    { ...step(0, 'generate-code', 'Generar código', 'COMPLETED', 8102), model: 'llama3.2:3b', output: 'class A {}', errorMessage: null },
    { ...step(1, 'review-code', 'Code review', 'COMPLETED', 4243), model: 'llama3.2:3b', output: 'LGTM', errorMessage: null },
  ],
};

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
/** Text a sighted user sees: the element's text without its visually hidden parts. */
function visibleText(el: Element | null | undefined): string {
  if (!el) {
    return '';
  }
  const clone = el.cloneNode(true) as Element;
  clone.querySelectorAll('.visually-hidden').forEach((n) => n.remove());
  return text(clone);
}
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Decluttered console (S6)', () => {
  let http: HttpTestingController;
  let server: SseServerStub;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;

  beforeEach(async () => {
    server = new SseServerStub();
    vi.stubGlobal('fetch', server.fetch);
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

  function button(name: string): HTMLButtonElement | null {
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  const outputPanel = () => root.querySelector('section[aria-labelledby="output-heading"]');
  const history = () => root.querySelector<HTMLElement>('[aria-label="Historial de ejecuciones"]')!;
  /** Workbench column (S10): one section per stage. */
  const rows = () => Array.from(root.querySelectorAll<HTMLElement>('main ol[aria-label="Etapas del pipeline"] > li.stage'));
  const row = (name: string) => rows().find((r) => text(r.querySelector('h3')).includes(name))!;
  const outputBlock = () => root.querySelector('main li.stage .out');

  async function startRun(): Promise<void> {
    const prompt = root.querySelector<HTMLTextAreaElement>('#prompt-input')!;
    prompt.value = PROMPT;
    prompt.dispatchEvent(new Event('input'));
    await settle();
    button('Ejecutar pipeline')!.click();
    await settle();
  }

  async function send(event: string, data: unknown): Promise<void> {
    server.send(event, data);
    await settle();
  }

  async function finishRun(): Promise<void> {
    server.close();
    await settle();
    http.expectOne('/api/runs').flush([RUN_A]);
    await settle();
  }

  describe('output panel', () => {
    it('is hidden while idle, so the column takes the space without a placeholder', async () => {
      await render([RUN_A]);

      expect(outputPanel()).toBeNull();
      expect(outputBlock()).toBeNull();
      expect(text(root)).not.toContain('Etapa lista');
      // S1: the history moved to /historial; idle, the workbench is only the prompt and the run column.
      expect(root.querySelector('[aria-label="Historial de ejecuciones"]')).toBeNull();
      const column = Array.from(root.querySelector('main')!.children).filter((el) => el.tagName !== 'H1' && el.tagName !== 'APP-ERROR-BANNER');
      expect(column).toEqual([root.querySelector('form'), root.querySelector('section')]);
      // S10: a stage that has not started is not a disclosure, so nothing is selectable or marked as open.
      expect(root.querySelectorAll('main li.stage h3 button')).toHaveLength(0);
      expect(root.querySelector('main [aria-expanded]')).toBeNull();
    });

    it('appears for a stage once it starts, not before', async () => {
      await render([RUN_A]);
      await startRun();
      expect(outputBlock()).toBeNull();
      expect(text(row('Generar código').querySelector('.st-word'))).toBe('en espera');

      await send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
      expect(row('Generar código').querySelector('.out')).not.toBeNull();
      expect(row('Generar código').querySelector('h3 button')!.getAttribute('aria-expanded')).toBe('true');
      expect(row('Code review').querySelector('.out')).toBeNull();
      await finishRun();
    });

    it('appears while a run is in progress and stays with its output after the run ends', async () => {
      await render([RUN_A]);
      await startRun();

      await send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
      expect(outputBlock()).not.toBeNull();
      await send('step_chunk', { stepIndex: 0, chunk: 'record Money() {}' });
      await finishRun();
      expect(outputBlock()).not.toBeNull();
      expect(text(row('Generar código').querySelector('.out'))).toContain('record Money() {}');
    });

    it('appears for a saved run on its page and stays hidden in the idle workbench', async () => {
      await render([RUN_A]);
      // Saved runs are opened from the history page (S1) on their own page (S2).
      await goTo('/historial');
      history().querySelector<HTMLAnchorElement>('tbody th[scope="row"] a')!.click();
      await settle();
      http.expectOne('/api/runs/run-a').flush(DETAIL_A);
      await settle();
      expect(outputPanel()).not.toBeNull();
      expect(text(root.querySelector('#output-heading'))).toBe('Salida · Generar código');

      // Back in the workbench, nothing of the saved run is shown.
      await goTo('/');
      expect(outputPanel()).toBeNull();
    });
  });

  describe('waterfall rows', () => {
    const HISTORY = [RUN_A, RUN_B];

    it('drops the axis caption and legend, and shows no duration for pending stages', async () => {
      await render(HISTORY);

      expect(text(root.querySelector('main'))).not.toMatch(/eje 0/);
      expect(root.querySelector('.wf-legend')).toBeNull();
      expect(text(root.querySelector('main'))).not.toContain('mediana de corridas anteriores');
      expect(rows()).toHaveLength(2);
      for (const r of rows()) {
        // S10 (artboard 01): every stage says its status in a quiet word, with a decorative glyph.
        expect(text(r.querySelector('.st-word'))).toBe('en espera');
        expect(r.querySelector('.sg')!.getAttribute('aria-hidden')).toBe('true');
        expect(text(r.querySelector('.st-time'))).toBe('—');
      }
    });

    it('shows the median value on hover and keeps it in the accessible text', async () => {
      await render(HISTORY);

      const generate = row('Generar código');
      // Median of 8102 and 30000.
      expect(generate.querySelector('.tbar')?.getAttribute('title')).toBe('mediana 19.1 s de 2 corridas anteriores');
      expect(text(generate.querySelector('.tbar .visually-hidden'))).toContain('mediana 19.1 s de 2 corridas anteriores');
    });

    it('shows the status word and a decorative glyph on every stage: running, completed and failed', async () => {
      await render(HISTORY);
      await startRun();
      await send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });

      const running = row('Generar código');
      expect(visibleText(running.querySelector('.st-word'))).toBe('ejecutando');
      expect(running.querySelector('.sg[aria-hidden="true"]')!.textContent).toBe('●');

      await send('step_completed', {
        stepIndex: 0,
        result: {
          stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', model: 'llama3.2:3b',
          output: 'record Money() {}', durationMs: 1200, status: 'COMPLETED', errorMessage: null,
        },
      });
      const done = row('Generar código');
      expect(visibleText(done.querySelector('.st-word'))).toBe('completada');
      expect(done.querySelector('.sg[aria-hidden="true"]')!.textContent).toBe('✓');
      expect(text(done.querySelector('.st-time'))).toBe('1.2 s');

      await send('step_started', { stepIndex: 1, displayName: 'Code review', model: 'llama3.2:3b' });
      await send('step_failed', {
        stepIndex: 1,
        result: {
          stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review', model: 'llama3.2:3b',
          output: '', durationMs: 300, status: 'FAILED', errorMessage: 'boom',
        },
      });
      const failed = row('Code review');
      expect(visibleText(failed.querySelector('.st-word'))).toBe('error');
      expect(failed.querySelector('.sg[aria-hidden="true"]')!.textContent).toBe('✕');
      expect(text(failed.querySelector('.st-time'))).toBe('300 ms');
      await finishRun();
    });

    it('shows the status word and a decorative glyph for a cancelled stage', async () => {
      await render(HISTORY);
      await startRun();
      await send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
      button('Cancelar')!.click();
      await settle();
      http.expectOne('/api/runs').flush([RUN_A]);
      await settle();

      const cancelled = row('Generar código');
      expect(visibleText(cancelled.querySelector('.st-word'))).toBe('cancelada');
      expect(cancelled.querySelector('.sg[aria-hidden="true"]')!.textContent).toBe('■');
    });
  });

  describe('history table', () => {
    const headers = () => Array.from(history().querySelectorAll('thead th')).map(text);
    const runRows = () =>
      Array.from(history().querySelectorAll<HTMLTableRowElement>('tbody tr')).filter((tr) => tr.querySelector('th[scope="row"]'));
    const groupLabels = () => Array.from(history().querySelectorAll('tbody th[scope="rowgroup"]')).map(text);
    function cells(tr: HTMLTableRowElement): Record<string, Element> {
      const names = headers();
      return Object.fromEntries(Array.from(tr.cells).map((cell, i) => [names[i], cell]));
    }

    it('shows totals in seconds, a stacked per-stage bar and the target name once per group', async () => {
      await render([RUN_A, RUN_B, AGENT_RUN, LEGACY_RUN]);
      await goTo('/historial');

      expect(headers()).toEqual(['Fecha', 'Estado', 'Etapas', 'Total']);
      // The target is named once per group (all its runs together), with the run count.
      expect(groupLabels()).toEqual([
        // The third run is stored as 'Pipeline antiguo', but its id is in the catalog: the current
        // name wins and it joins the pipeline's group.
        'Pipeline de Desarrollo · 3',
        'Generador de código · 1',
      ]);
      // Rows follow their group: the pipeline's three runs, then the agent's.
      const [a, b, legacy, agent] = runRows().map(cells);

      // Each row shows only what differs: the target name is not repeated visibly.
      expect(visibleText(a['Fecha'])).not.toContain('Pipeline de Desarrollo');
      expect(text(a['Fecha'])).toContain('Pipeline de Desarrollo');
      expect(a['Fecha'].querySelector('time')?.getAttribute('datetime')).toBe('2026-01-11T12:00:00Z');
      // The model shows on every row (the group header carries only the name and the count).
      expect(visibleText(a['Fecha'])).toContain('llama3.2:3b');
      expect(visibleText(b['Fecha'])).toContain('qwen2.5:7b');

      expect(text(a['Total'])).toBe('12.3 s');
      expect(text(b['Total'])).toBe('56.1 s');
      expect(text(agent['Total'])).toBe('862 ms');
      expect(text(legacy['Total'])).toBe('400 ms');

      // One segment per stage, proportional to the total, hidden from assistive technology.
      const stack = a['Etapas'].querySelector('.stack')!;
      expect(stack.getAttribute('aria-hidden')).toBe('true');
      const segments = Array.from(stack.querySelectorAll<HTMLElement>('.seg'));
      expect(segments).toHaveLength(2);
      expect(parseFloat(segments[0].style.width)).toBeCloseTo((8102 / 12345) * 100, 1);
      expect(parseFloat(segments[1].style.width)).toBeCloseTo((4243 / 12345) * 100, 1);
      expect(segments[0].getAttribute('title')).toBe('Generar código · 8.1 s');
      // The per-stage detail lives in the row's accessible text.
      expect(text(a['Etapas'].querySelector('.visually-hidden'))).toBe('Generar código 8.1 s; Code review 4.2 s');
      expect(text(agent['Etapas'].querySelector('.visually-hidden'))).toBe('Generador de código 862 ms (Error)');
      expect(agent['Etapas'].querySelector('.seg')?.getAttribute('data-status')).toBe('FAILED');
      // Without a breakdown: a marked "—", never a number.
      expect(legacy['Etapas'].querySelector('.stack')).toBeNull();
      expect(text(legacy['Etapas'])).toBe('— No disponible');
    });

    it('drops the horizontal-scroll sentence but keeps the labelled scroll region', async () => {
      await render([RUN_A]);
      await goTo('/historial');

      expect(text(history())).not.toContain('La tabla se desplaza horizontalmente');
      const region = history().querySelector('[role="region"]')!;
      expect(region.getAttribute('tabindex')).toBe('0');
      // Named by the history page's single title.
      expect(text(root.querySelector(`#${region.getAttribute('aria-labelledby')}`))).toBe('Historial de ejecuciones');
      expect(region.getAttribute('aria-describedby')).toBeNull();
    });
  });

  describe('helper copy', () => {
    it('puts the shortcut in the run button and drops the description and the textarea hint', async () => {
      await render([RUN_A]);

      const run = button('Ejecutar pipeline')!;
      expect(run).not.toBeNull();
      expect(text(run)).toBe('Ejecutar · Ctrl+Enter');
      expect(run.getAttribute('aria-keyshortcuts')).toBe('Control+Enter Meta+Enter');
      expect(root.querySelector('#prompt-hint')).toBeNull();
      expect(text(root)).not.toContain('Atajo de teclado');
      expect(text(root.querySelector('main'))).not.toContain('Código -> Review');
    });
  });
});
