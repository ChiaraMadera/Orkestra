import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { CLOCK } from './core/utils/clock';
import { formatDayYear } from './core/utils/observatory';

/**
 * T4 (S1, S4, S6, S8): the `/observatorio` page. Bands per stage, marks per observation, the
 * "Mejor" rule with its reasons, filters, hidden models, selection, keyboard navigation, the
 * Bitácora (text equivalent with links) and the loading / error / empty states.
 */

const DAY = 86_400_000;
const NOW = Date.parse('2026-05-14T18:41:00Z');

const PIPELINES = [
  {
    id: 'dev',
    displayName: 'Pipeline de Desarrollo',
    description: 'Código -> Review',
    steps: [
      { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' },
      { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
    ],
  },
  {
    id: 'bug',
    displayName: 'Corrección de bugs',
    description: 'Diagnóstico',
    steps: [{ stepId: 'diagnose', agentId: 'bug-analyzer', displayName: 'Diagnóstico' }],
  },
];
const AGENTS = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b', 'qwen3:8b'] };

type Spec = ['C' | 'F' | 'X', number];
const STATUS = { C: 'COMPLETED', F: 'FAILED', X: 'CANCELLED' } as const;

function run(id: string, pipelineId: string, model: string, daysAgo: number, steps: Spec[]) {
  const names =
    pipelineId === 'dev'
      ? [['generate-code', 'Generar código'], ['review-code', 'Code review']]
      : [['diagnose', 'Diagnóstico']];
  return {
    id,
    pipelineId,
    pipelineName: pipelineId === 'dev' ? 'Pipeline de Desarrollo' : 'Corrección de bugs',
    model,
    status: 'COMPLETED',
    totalDurationMs: 0,
    stepCount: steps.length,
    createdAt: new Date(NOW - daysAgo * DAY).toISOString(),
    steps: steps.map(([s, durationMs], stepIndex) => ({
      stepIndex,
      stepId: names[stepIndex][0],
      agentId: `agent-${names[stepIndex][0]}`,
      displayName: names[stepIndex][1],
      status: STATUS[s],
      durationMs,
    })),
  };
}

const L = 'llama3.2:3b';
const Q = 'qwen3:8b';
/**
 * Pipeline `dev` (newest first, as the API returns it). Stage "Generar código": llama n=4 (median
 * 1.8 s) vs qwen n=3 (5.0 s) → best llama. Stage "Code review": llama n=2 and qwen n=2 → insufficient.
 * `l0` is 15 days old (only in 30 days / all), `q0` 45 days old (only in "all"; it gives qwen n=3 in
 * the review stage but at 75 % completion, so the review stage changes from "n<3" to "Ninguno llega a 80 %"). Pipeline `bug`: llama 3 completed + 1 failed
 * (75 %), all older than 7 days → "Ninguno llega a 80 %" and an empty 7-day period.
 */
const RUNS = [
  run('l1', 'dev', L, 1, [['C', 1000], ['C', 800]]),
  run('l2', 'dev', L, 2, [['C', 2000], ['C', 900]]),
  run('l3', 'dev', L, 3, [['C', 3000], ['F', 100]]),
  run('q1', 'dev', Q, 4, [['C', 4000], ['C', 1000]]),
  run('q2', 'dev', Q, 5, [['C', 5000], ['C', 1100]]),
  run('q3', 'dev', Q, 6, [['C', 6000], ['F', 200]]),
  run('b1', 'bug', L, 10, [['C', 1000]]),
  run('b2', 'bug', L, 11, [['C', 1100]]),
  run('b3', 'bug', L, 12, [['C', 1200]]),
  run('b4', 'bug', L, 13, [['F', 300]]),
  run('l0', 'dev', L, 15, [['C', 1500], ['X', 50]]),
  run('q0', 'dev', Q, 45, [['C', 7000], ['C', 1200]]),
];

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Observatorio page', () => {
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
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        provideRouter(routes),
        { provide: CLOCK, useValue: () => NOW },
      ],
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

  /** Loads the app on `url`; `runs` is the `/api/runs` body, `'pending'` leaves it unanswered, `'error'` fails it. */
  async function render(runs: unknown[] | 'pending' | 'error' = RUNS, url = '/observatorio'): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await router.navigateByUrl(url);
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    if (runs === 'error') {
      http.expectOne('/api/runs').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
    } else if (runs !== 'pending') {
      http.expectOne('/api/runs').flush(runs);
    }
    await settle();
  }

  async function go(url: string): Promise<void> {
    await router.navigateByUrl(url);
    await settle();
  }

  async function choose(select: HTMLSelectElement, value: string): Promise<void> {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
    await wait(80);
    await settle();
  }

  const heading = () => root.querySelector<HTMLElement>('h1');
  const pipelineSelect = () => root.querySelector<HTMLSelectElement>('#obs-pipeline')!;
  const periodSelect = () => root.querySelector<HTMLSelectElement>('#obs-period')!;
  const chart = () => root.querySelector<SVGElement>('svg.chart');
  const bands = () => Array.from(root.querySelectorAll<SVGGElement>('svg.chart g.band-g'));
  const marks = (band?: number) =>
    Array.from((band === undefined ? root : bands()[band]).querySelectorAll<SVGGElement>('g.mk'));
  const mark = (key: string) => root.querySelector<SVGGElement>(`g.mk[data-k="${key}"]`)!;
  const keys = (band: number) => marks(band).map((m) => m.getAttribute('data-k'));
  const bandBest = (band: number) => text(bands()[band].querySelector('.best'));
  const readout = () => root.querySelector<HTMLElement>('aside[aria-labelledby="h-lec"]')!;
  const readoutValues = () =>
    Object.fromEntries(
      Array.from(readout().querySelectorAll('dl .d')).map((d) => [text(d.querySelector('dt')), text(d.querySelector('dd'))]),
    );
  const instruments = () => root.querySelector<HTMLElement>('aside[aria-labelledby="h-ins"]')!;
  const instrumentRows = () => Array.from(instruments().querySelectorAll<HTMLTableRowElement>('tbody tr'));
  const logRows = () => Array.from(root.querySelectorAll<HTMLTableRowElement>('section.bit tbody tr'));
  const logLinks = () => Array.from(root.querySelectorAll<HTMLAnchorElement>('section.bit tbody a'));
  const count = () => text(root.querySelector('.count'));
  const liveRegion = () => root.querySelector<HTMLElement>('[aria-live]')!;
  const button = (name: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => (b.getAttribute('aria-label') ?? text(b)) === name,
    ) ?? null;
  const press = (el: Element, key: string) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

  describe('route', () => {
    it('renders with its title, a visually hidden h1 and the skip link on it', async () => {
      await render();

      expect(router.url).toBe('/observatorio');
      expect(document.title).toBe('Observatorio | Orkestra');
      expect(text(heading())).toBe('Observatorio');
      expect(heading()!.classList.contains('visually-hidden')).toBe(true);
      expect(heading()!.getAttribute('tabindex')).toBe('-1');
      expect(root.querySelectorAll('h1')).toHaveLength(1);
      const skip = root.querySelector<HTMLAnchorElement>('a.skip-link')!;
      expect(root.querySelector(skip.getAttribute('href')!)).toBe(heading());
      expect(heading()!.id).toBe('observatory-heading');
      expect(skip.textContent?.trim()).toBe('Saltar al observatorio');
    });

    it('moves focus to the heading on in-app navigation, not on the first load', async () => {
      await render(RUNS, '/');
      await go('/observatorio');
      expect(document.title).toBe('Observatorio | Orkestra');
      expect(document.activeElement).toBe(heading());
    });

    it('marks Observatorio as the current page in the top bar', async () => {
      await render();
      const link = Array.from(root.querySelectorAll<HTMLAnchorElement>('header nav a')).find(
        (a) => text(a) === 'Observatorio',
      )!;
      expect(link.getAttribute('aria-current')).toBe('page');
    });

    it("has exactly one live region (the app's) and a labelled heading for each area", async () => {
      await render();
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(root.querySelector('[role="status"], [role="alert"]')).toBeNull();
      expect(text(root.querySelector('#h-ins'))).toBe('Instrumentos');
      expect(text(root.querySelector('#h-carta'))).toBe('Carta de observación');
      expect(text(root.querySelector('#h-lec'))).toBe('Lectura');
      expect(text(root.querySelector('#h-bit'))).toBe('Bitácora');
    });

    it('has the chart main, two side panels and a footer holding the Bitácora, filters inside the chart header', async () => {
      await render();
      expect(root.querySelector('main#carta')).not.toBeNull();
      expect(root.querySelectorAll('aside')).toHaveLength(2);
      expect(root.querySelector('footer section.bit')).not.toBeNull();
      expect(root.querySelector('main')!.contains(periodSelect())).toBe(true);
      expect(root.querySelector('main')!.contains(pipelineSelect())).toBe(true);
    });
  });

  describe('chart', () => {
    it('draws one band per stage with the stage names and an accessible name', async () => {
      await render();

      expect(bands()).toHaveLength(2);
      expect(bands().map((b) => text(b.querySelector('.stage')))).toEqual(['1. Generar código', '2. Code review']);
      expect(chart()!.getAttribute('role')).toBe('group');
      const name = chart()!.getAttribute('aria-label')!;
      expect(name).toContain('Pipeline de Desarrollo');
      expect(name).toContain('14 observaciones');
      expect(name).toContain('Bitácora');
    });

    it('draws one mark per observation, with the shape of its model, ✕ for failed and a hollow □ for cancelled', async () => {
      await render();

      expect(marks()).toHaveLength(14);
      expect(marks(0)).toHaveLength(7);
      expect(marks(1)).toHaveLength(7);
      // llama sorts first → hue 1 and ○; qwen second → hue 2 and □.
      expect(mark('l1:generate-code').getAttribute('data-m')).toBe('0');
      expect(mark('l1:generate-code').querySelector('circle')).not.toBeNull();
      expect(mark('q1:generate-code').getAttribute('data-m')).toBe('1');
      expect(mark('q1:generate-code').querySelector('rect.glyph')).not.toBeNull();
      expect(mark('l3:review-code').getAttribute('data-st')).toBe('F');
      expect(mark('l3:review-code').querySelector('path')).not.toBeNull();
      expect(mark('l0:review-code').getAttribute('data-st')).toBe('X');
      expect(mark('l0:review-code').querySelector('rect.glyph')!.getAttribute('fill')).toBe('none');
    });

    it('names each mark with model, stage, duration, status and run', async () => {
      await render();
      const label = mark('l3:review-code').getAttribute('aria-label')!;
      expect(label).toContain('llama3.2:3b');
      expect(label).toContain('Code review');
      expect(label).toContain('100 ms');
      expect(label).toContain('error');
      expect(label).toContain('ejecución l3');
      expect(mark('l1:generate-code').getAttribute('role')).toBe('button');
    });

    it('draws a median tick per model that qualifies (n ≥ 3), with a text title', async () => {
      await render();
      const ticks = bands()[0].querySelectorAll('line.tk');
      expect(ticks).toHaveLength(2);
      expect(text(ticks[0].querySelector('title'))).toBe('Mediana de llama3.2:3b en Generar código: 1.8 s, n=4');
      // Review stage: nobody has n ≥ 3 → no ticks.
      expect(bands()[1].querySelectorAll('line.tk')).toHaveLength(0);
    });

    it('draws a shared time axis and a duration axis per band', async () => {
      await render();
      expect(chart()!.querySelectorAll('.xaxis text').length).toBeGreaterThan(1);
      for (const band of bands()) {
        expect(band.querySelectorAll('text.ytick').length).toBeGreaterThan(1);
      }
    });

    it('shows "Mejor" per stage with its reasons', async () => {
      await render();
      expect(bandBest(0)).toBe('Mejor: llama3.2:3b');
      expect(bandBest(1)).toBe('n<3: insuficiente');
      expect(bands()[0].getAttribute('aria-label')).toContain('Mejor: llama3.2:3b');

      await choose(pipelineSelect(), 'bug');
      expect(bandBest(0)).toBe('Ninguno llega a 80 %');
      expect(Array.from(readout().querySelectorAll('.stages li')).map(text)[0]).toContain('Ninguno llega a 80 %');
    });
  });

  describe('filters', () => {
    it('lists the pipelines, defaults to the one with the latest run and 30 days', async () => {
      await render();
      expect(Array.from(pipelineSelect().options).map((o) => o.textContent!.trim())).toEqual([
        'Pipeline de Desarrollo',
        'Corrección de bugs',
      ]);
      expect(pipelineSelect().value).toBe('dev');
      expect(periodSelect().value).toBe('30d');
      expect(Array.from(periodSelect().options).map((o) => o.value)).toEqual(['7d', '30d', 'all']);
      expect(count()).toBe('14 obs.');
      expect(root.querySelector('.count')!.getAttribute('aria-label')).toBe('14 observaciones');
    });

    it('gives both selects an accessible name', async () => {
      await render();
      expect(text(pipelineSelect().labels![0])).toBe('Pipeline');
      expect(text(periodSelect().labels![0])).toBe('Período');
    });

    it('recomputes marks, count, instruments and "Mejor" when the period changes', async () => {
      await render();

      await choose(periodSelect(), '7d');
      expect(marks()).toHaveLength(12);
      expect(count()).toBe('12 obs.');
      expect(instrumentRows().map((r) => text(r.querySelector('.mname')))).toEqual([L, Q]);
      expect(text(instrumentRows()[0].querySelector('td.n'))).toBe('3');

      await choose(periodSelect(), 'all');
      expect(marks()).toHaveLength(16);
      expect(count()).toBe('16 obs.');
      // q0 gives qwen n=3 in the review stage, but 3 of its 4 steps completed (75 %): no "Mejor".
      expect(bandBest(1)).toBe('Ninguno llega a 80 %');
    });

    it('recomputes everything when the pipeline changes', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');

      expect(bands()).toHaveLength(1);
      expect(marks()).toHaveLength(4);
      expect(count()).toBe('4 obs.');
      expect(instrumentRows().map((r) => text(r.querySelector('.mname')))).toEqual([L]);
      expect(marks().filter((m) => m.getAttribute('data-st') === 'F')).toHaveLength(1);
    });

    it('announces the result of a filter through the existing live region', async () => {
      await render();
      await choose(periodSelect(), '7d');
      expect(text(liveRegion())).toBe('Pipeline de Desarrollo, los últimos 7 días: 12 observaciones de 6 ejecuciones.');
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);

      await choose(pipelineSelect(), 'bug');
      expect(text(liveRegion())).toContain('Corrección de bugs');
      expect(text(liveRegion())).toContain('sin ejecuciones en los últimos 7 días');
    });
  });

  describe('instruments', () => {
    it('lists each model with its shape, n, median and completion for the selected stage', async () => {
      await render();

      expect(instrumentRows()).toHaveLength(2);
      const [llama, qwen] = instrumentRows();
      expect(llama.querySelector('.mname')!.getAttribute('aria-pressed')).toBe('true');
      expect(qwen.querySelector('.mname')!.getAttribute('aria-pressed')).toBe('false');
      expect(llama.classList.contains('sel')).toBe(true);
      expect(llama.querySelector('svg circle')).not.toBeNull();
      expect(qwen.querySelector('svg rect')).not.toBeNull();
      expect(Array.from(llama.cells).slice(2).map(text)).toEqual(['4', '1.8 s', '100 %']);
      expect(Array.from(qwen.cells).slice(2).map(text)).toEqual(['3', '5.0 s', '100 %']);
      expect(llama.querySelector<HTMLInputElement>('input[type="checkbox"]')!.getAttribute('aria-label')).toBe(
        'Mostrar llama3.2:3b en la carta',
      );
    });

    it('selecting a model updates the readout and the table', async () => {
      await render();
      instrumentRows()[1].querySelector<HTMLButtonElement>('.mname')!.click();
      await settle();

      expect(instrumentRows()[1].classList.contains('sel')).toBe(true);
      expect(instrumentRows()[0].classList.contains('sel')).toBe(false);
      expect(text(readout().querySelector('.ctx'))).toContain('Generar código · qwen3:8b');
      expect(readoutValues()['Mediana']).toBe('5.0 s');
      expect(readoutValues()['n']).toBe('3/3');
    });

    it('hiding a model removes its marks but keeps counting for "Mejor"', async () => {
      await render();
      const box = instrumentRows()[0].querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      box.click();
      await wait(80);
      await settle();

      expect(box.checked).toBe(false);
      expect(instrumentRows()[0].classList.contains('off')).toBe(true);
      expect(marks().filter((m) => m.getAttribute('data-m') === '0')).toHaveLength(0);
      expect(marks()).toHaveLength(6);
      expect(bands()[0].querySelectorAll('line.tk')).toHaveLength(1);
      // The hidden model still wins the stage (S4), and still shows its statistics.
      expect(bandBest(0)).toBe('Mejor: llama3.2:3b');
      expect(text(instrumentRows()[0].cells[2])).toBe('4');
      // The Bitácora lists only visible observations.
      expect(logRows().every((r) => !text(r).includes(L))).toBe(true);
      expect(text(liveRegion())).toContain('llama3.2:3b oculto');
    });
  });

  describe('readout', () => {
    it('shows the selected stage and model, the rule and "Mejor por etapa", without an observation block', async () => {
      await render();

      expect(text(readout().querySelector('.ctx'))).toContain('Generar código · llama3.2:3b');
      expect(Object.keys(readoutValues())).toEqual(['Mediana', 'p25–p75', 'n', '% comp.', 'Elegible']);
      expect(readoutValues()).toMatchObject({ Mediana: '1.8 s', n: '4/4', '% comp.': '100 %' });
      expect(readoutValues()['Elegible']).toContain('Sí');
      expect(text(readout().querySelector('.rule'))).toBe('Mejor = menor mediana · n ≥ 3 · ≥ 80 % comp.');
      const stages = Array.from(readout().querySelectorAll('.stages li')).map(text);
      expect(stages[0]).toContain('1. Generar código');
      expect(stages[0]).toContain('llama3.2:3b');
      expect(stages[0]).toContain('n=4');
      expect(stages[1]).toContain('n<3: insuficiente');
      expect(readout().querySelector('a[href^="/historial/"]')).toBeNull();
      expect(text(readout())).not.toContain('Observación');
    });

    it('shows a dash with n when a model has fewer than 3 completed steps in the stage', async () => {
      await render();
      readout().querySelectorAll<HTMLButtonElement>('.stages button')[1].click();
      await settle();
      expect(text(readout().querySelector('.ctx'))).toContain('Code review · llama3.2:3b');
      expect(readoutValues()['Mediana']).toBe('—');
      expect(readoutValues()['n']).toBe('2/4');
      expect(readoutValues()['Elegible']).toContain('n<3');
      expect(readout().querySelector('.stages button[aria-current="true"]')!.textContent).toContain('Code review');
    });

    it('clicking a mark selects it and fills the observation block with a link to the run', async () => {
      await render();
      mark('q2:generate-code').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await settle();

      expect(mark('q2:generate-code').getAttribute('aria-pressed')).toBe('true');
      expect(text(readout().querySelector('.ctx'))).toContain('Generar código · qwen3:8b');
      expect(instrumentRows()[1].classList.contains('sel')).toBe(true);
      expect(readout().querySelector<HTMLAnchorElement>('a[href="/historial/q2"]')).not.toBeNull();
      expect(text(readout())).toContain('Observación');
      expect(text(readout())).toContain('5.0 s');
      expect(text(readout())).toContain('Completado');
    });

    it('focusing a mark selects it too', async () => {
      await render();
      mark('l3:review-code').focus();
      await settle();
      expect(text(readout().querySelector('.ctx'))).toContain('Code review · llama3.2:3b');
      expect(readout().querySelector('a[href="/historial/l3"]')).not.toBeNull();
      expect(text(readout())).toContain('Error');
    });

    it('drops the observation block when its model gets hidden', async () => {
      await render();
      mark('l1:generate-code').dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await settle();
      expect(readout().querySelector('a[href="/historial/l1"]')).not.toBeNull();
      instrumentRows()[0].querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
      await settle();
      expect(readout().querySelector('a[href="/historial/l1"]')).toBeNull();
    });
  });

  describe('keyboard', () => {
    it('keeps one tab stop per band (roving tabindex), on the newest mark by default', async () => {
      await render();
      for (const band of [0, 1]) {
        expect(marks(band).filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
      }
      expect(keys(0)).toEqual([
        'l0:generate-code',
        'q3:generate-code',
        'q2:generate-code',
        'q1:generate-code',
        'l3:generate-code',
        'l2:generate-code',
        'l1:generate-code',
      ]);
      expect(mark('l1:generate-code').getAttribute('tabindex')).toBe('0');
    });

    it('moves with Left/Right/Home/End inside a band and updates the tab stop', async () => {
      await render();
      mark('l1:generate-code').focus();
      await settle();

      press(document.activeElement!, 'ArrowLeft');
      await settle();
      expect(document.activeElement).toBe(mark('l2:generate-code'));
      expect(mark('l2:generate-code').getAttribute('tabindex')).toBe('0');
      expect(mark('l1:generate-code').getAttribute('tabindex')).toBe('-1');

      press(document.activeElement!, 'Home');
      await settle();
      expect(document.activeElement).toBe(mark('l0:generate-code'));

      press(document.activeElement!, 'ArrowLeft');
      await settle();
      expect(document.activeElement).toBe(mark('l0:generate-code'));

      press(document.activeElement!, 'End');
      await settle();
      expect(document.activeElement).toBe(mark('l1:generate-code'));

      press(document.activeElement!, 'ArrowRight');
      await settle();
      expect(document.activeElement).toBe(mark('l1:generate-code'));
    });

    it('jumps between bands with Up/Down to the closest observation in time', async () => {
      await render();
      mark('q2:generate-code').focus();
      await settle();

      press(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement).toBe(mark('q2:review-code'));
      expect(text(readout().querySelector('.ctx'))).toContain('Code review · qwen3:8b');

      press(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement).toBe(mark('q2:review-code'));

      press(document.activeElement!, 'ArrowUp');
      await settle();
      expect(document.activeElement).toBe(mark('q2:generate-code'));
    });

    it('ignores other keys', async () => {
      await render();
      mark('l1:generate-code').focus();
      const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
      mark('l1:generate-code').dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe('Bitácora', () => {
    it('lists the 7 latest observations as links to their run, with a caption and the count', async () => {
      await render();

      expect(logRows()).toHaveLength(7);
      expect(logLinks().map((a) => a.getAttribute('href'))).toEqual([
        '/historial/l1',
        '/historial/l1',
        '/historial/l2',
        '/historial/l2',
        '/historial/l3',
        '/historial/l3',
        '/historial/q1',
      ]);
      const table = root.querySelector('section.bit table')!;
      expect(text(table.querySelector('caption'))).toContain('Últimas observaciones');
      expect(Array.from(table.querySelectorAll('thead th')).map(text)).toEqual([
        'Fecha',
        'Ejecución',
        'Etapa',
        'Modelo',
        'Duración',
        'Estado',
      ]);
      expect(text(root.querySelector('section.bit .label'))).toBe('7 de 14');
      // Newest first: the review stage of the newest run comes before its generation stage.
      expect(text(logRows()[0])).toContain('Code review');
      expect(text(logRows()[0])).toContain('800 ms');
      expect(text(logRows()[0])).toContain('Completado');
      expect(logLinks()[0].getAttribute('aria-label')).toContain('Ejecución l1, Code review, llama3.2:3b');
      expect(text(logRows()[4])).toContain('Error');
    });
  });

  describe('states', () => {
    it('shows a loading state while the history is on its way', async () => {
      await render('pending');
      expect(text(root.querySelector('.plot'))).toContain('Cargando observaciones…');
      expect(chart()).toBeNull();
      expect(count()).toBe('— obs.');
      http.expectOne('/api/runs').flush(RUNS);
      await settle();
      expect(chart()).not.toBeNull();
    });

    it('shows an error with a retry that asks the store to refresh again', async () => {
      await render('error');
      expect(text(root.querySelector('.plot'))).toContain('No se pudieron cargar las observaciones');
      expect(chart()).toBeNull();

      button('Reintentar')!.click();
      await settle();
      http.expectOne('/api/runs').flush(RUNS);
      await settle();

      expect(text(root.querySelector('.plot'))).not.toContain('No se pudieron');
      expect(marks()).toHaveLength(14);
    });

    it('shows "Todavía no hay ejecuciones" with a link to the workbench when there are no runs at all', async () => {
      await render([]);
      expect(text(root.querySelector('.plot'))).toContain('Todavía no hay ejecuciones');
      expect(root.querySelector<HTMLAnchorElement>('.plot a')!.getAttribute('href')).toBe('/');
      expect(chart()).toBeNull();
      expect(count()).toBe('— obs.');
    });

    it('treats runs without steps as having no observations', async () => {
      await render([{ ...RUNS[0], steps: undefined }]);
      expect(text(root.querySelector('.plot'))).toContain('Todavía no hay ejecuciones');
    });

    it('shows the empty period state with the date of the last run and a way to widen it', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');
      await choose(periodSelect(), '7d');

      expect(chart()).toBeNull();
      const plot = text(root.querySelector('.plot'));
      expect(plot).toContain('Sin ejecuciones de Corrección de bugs en los últimos 7 días');
      expect(plot).toContain(`La última fue el ${formatDayYear(NOW - 10 * DAY)}`);
      expect(count()).toBe('— obs.');
      expect(text(root.querySelector('section.bit tbody'))).toContain('Sin observaciones en los últimos 7 días');
      expect(text(readout())).toContain('Sin observaciones en este período');

      button('Ver últimos 30 días')!.click();
      await wait(80);
      await settle();
      expect(periodSelect().value).toBe('30d');
      expect(marks()).toHaveLength(4);
      expect(document.activeElement).toBe(root.querySelector('main'));
    });

    it('shows a pipeline without runs as "Todavía no hay ejecuciones de …"', async () => {
      await render(RUNS.filter((r) => r.pipelineId === 'dev'));
      await choose(pipelineSelect(), 'bug');
      expect(text(root.querySelector('.plot'))).toContain('Todavía no hay ejecuciones de Corrección de bugs');
    });

    it('keeps the last list and says so when a later refresh fails', async () => {
      await render();
      const refresh = fixture.componentInstance.store.refreshHistory();
      http.expectOne('/api/runs').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
      await refresh;
      await settle();
      expect(marks()).toHaveLength(14);
      expect(text(root.querySelector('.plot'))).not.toContain('No se pudieron cargar');
      expect(text(root.querySelector('main'))).toContain('No se pudo actualizar');
    });
  });
});
