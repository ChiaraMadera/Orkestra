import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { CLOCK } from './core/utils/clock';
import { formatDateTime, formatDay, formatDayYear } from './core/utils/observatory';

/**
 * T8 (S4, S6, S8, S9, L15): the `/observatorio` page, chart first. One band per stage with the
 * answer sentence, the "Por modelo" and "En el tiempo" views, the tooltip, "Ver datos" (tables and
 * Bitácora folded under a `<details>`), keyboard navigation and the loading / error / empty states.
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
  const bands = () => Array.from(root.querySelectorAll<HTMLElement>('section.band'));
  const charts = () => Array.from(root.querySelectorAll<SVGElement>('svg.chart'));
  const marks = (band?: number) =>
    Array.from((band === undefined ? root : bands()[band]).querySelectorAll<SVGGElement>('g.mk'));
  const mark = (key: string) => root.querySelector<SVGGElement>(`g.mk[data-k="${key}"]`)!;
  const keys = (band: number) => marks(band).map((m) => m.getAttribute('data-k'));
  const markX = (m: Element) => Number(m.querySelector('rect.hit')!.getAttribute('x'));
  const verdict = (band: number) => text(bands()[band].querySelector('.verdict'));
  const cols = (band: number) => Array.from(bands()[band].querySelectorAll<SVGGElement>('g.col'));
  const legend = () => root.querySelector<HTMLElement>('.legend')!;
  const legendItems = () => Array.from(legend().querySelectorAll<HTMLElement>('.lg'));
  const toggle = (name: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('.seg button')).find((b) => text(b) === name)!;
  const tip = () => root.querySelector<HTMLElement>('.tip');
  const status = () => text(root.querySelector('footer.status'));
  const details = () => root.querySelector<HTMLDetailsElement>('details.data')!;
  const dataTables = () => Array.from(details().querySelectorAll<HTMLTableElement>('.dgrid table'));
  const logRows = () => Array.from(root.querySelectorAll<HTMLTableRowElement>('.dbit tbody tr'));
  const logLinks = () => Array.from(root.querySelectorAll<HTMLAnchorElement>('.dbit tbody a'));
  const liveRegion = () => root.querySelector<HTMLElement>('[aria-live]')!;
  const button = (name: string) =>
    Array.from(root.querySelectorAll<HTMLButtonElement>('button')).find(
      (b) => (b.getAttribute('aria-label') ?? text(b)) === name,
    ) ?? null;
  const press = (el: Element, key: string) =>
    el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
  const escape = () => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const hover = async (key: string) => {
    mark(key).dispatchEvent(new MouseEvent('mouseenter'));
    await settle();
  };
  const click = async (el: Element) => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
  };
  async function showTime(): Promise<void> {
    toggle('En el tiempo').click();
    await wait(80);
    await settle();
  }

  describe('route', () => {
    it('renders with its title, a visible h1 in the toolbar and the skip link on it', async () => {
      await render();

      expect(router.url).toBe('/observatorio');
      expect(document.title).toBe('Observatorio | Orkestra');
      expect(text(heading())).toBe('Observatorio');
      expect(heading()!.classList.contains('visually-hidden')).toBe(false);
      expect(heading()!.getAttribute('tabindex')).toBe('-1');
      expect(root.querySelectorAll('h1')).toHaveLength(1);
      expect(root.querySelector('.tool')!.contains(heading())).toBe(true);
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

    it('has exactly one live region (the app\'s), also with the tooltip open and after toggling the view', async () => {
      await render();
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(root.querySelector('[role="status"], [role="alert"]')).toBeNull();
      await showTime();
      await click(mark('l1:generate-code'));
      expect(tip()).not.toBeNull();
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(root.querySelector('[role="status"], [role="alert"]')).toBeNull();
    });

    it('has no side panels: the toolbar, the bands, "Ver datos" and a status line, all inside the main', async () => {
      await render();
      expect(root.querySelectorAll('aside')).toHaveLength(0);
      const main = root.querySelector('main')!;
      expect(main.getAttribute('aria-labelledby')).toBe('observatory-heading');
      for (const el of [pipelineSelect(), periodSelect(), legend(), toggle('Por modelo'), details()]) {
        expect(main.contains(el)).toBe(true);
      }
      expect(root.querySelector('footer.status')).not.toBeNull();
      expect(root.querySelector('#h-ins, #h-lec, #h-carta')).toBeNull();
    });
  });

  describe('toolbar', () => {
    it('lists the pipelines, defaults to the one with the latest run, 30 days and the "Por modelo" view', async () => {
      await render();
      expect(Array.from(pipelineSelect().options).map((o) => o.textContent!.trim())).toEqual([
        'Pipeline de Desarrollo',
        'Corrección de bugs',
      ]);
      expect(pipelineSelect().value).toBe('dev');
      expect(periodSelect().value).toBe('30d');
      expect(Array.from(periodSelect().options).map((o) => [o.value, o.textContent!.trim()])).toEqual([
        ['7d', '7 días'],
        ['30d', '30 días'],
        ['all', 'Todo'],
      ]);
      expect(toggle('Por modelo').getAttribute('aria-pressed')).toBe('true');
      expect(toggle('En el tiempo').getAttribute('aria-pressed')).toBe('false');
      expect(root.querySelector('.seg')!.getAttribute('aria-label')).toBe('Vista');
    });

    it('gives both selects an accessible name', async () => {
      await render();
      expect(text(pipelineSelect().labels![0])).toBe('Pipeline');
      expect(text(periodSelect().labels![0])).toBe('Período');
    });

    it('shows the observation count and the span of the period in the status line', async () => {
      await render();
      expect(status()).toBe(`${formatDay(NOW - 15 * DAY)} – ${formatDay(NOW - DAY)} · 7 ejec. · 14 obs.`);
    });

    it('recomputes marks, status line, legend and sentences when the period changes', async () => {
      await render();

      await choose(periodSelect(), '7d');
      expect(marks()).toHaveLength(12);
      expect(status()).toContain('6 ejec. · 12 obs.');
      expect(legendItems().map((i) => text(i))).toEqual([L, Q]);

      await choose(periodSelect(), 'all');
      expect(marks()).toHaveLength(16);
      expect(status()).toContain('8 ejec. · 16 obs.');
      // q0 gives qwen n=3 in the review stage, but 3 of its 4 steps completed (75 %): no winner.
      expect(verdict(1)).toBe('Sin ganador: ninguno llega a 80 % completadas');
    });

    it('recomputes everything when the pipeline changes', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');

      expect(bands()).toHaveLength(1);
      expect(marks()).toHaveLength(4);
      expect(status()).toContain('4 obs.');
      expect(legendItems().map((i) => text(i))).toEqual([L]);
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

  describe('legend', () => {
    it('draws a checkbox per model with its shape and hue, the name and an accessible name', async () => {
      await render();

      expect(legend().getAttribute('role')).toBe('group');
      expect(legend().getAttribute('aria-label')).toBe('Modelos');
      expect(legendItems()).toHaveLength(2);
      const [llama, qwen] = legendItems();
      expect(llama.getAttribute('data-m')).toBe('0');
      expect(qwen.getAttribute('data-m')).toBe('1');
      expect(llama.querySelector('svg circle')).not.toBeNull();
      expect(qwen.querySelector('svg rect')).not.toBeNull();
      const box = llama.querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      expect(box.checked).toBe(true);
      expect(box.getAttribute('aria-label')).toBe('Mostrar llama3.2:3b');
    });

    it('underlines the selected model (toggling on click) and selects the model of a clicked mark', async () => {
      await render();
      const names = () => Array.from(legend().querySelectorAll<HTMLButtonElement>('button.mname'));
      expect(names().every((n) => !n.classList.contains('sel'))).toBe(true);

      names()[1].click();
      await settle();
      expect(names()[1].classList.contains('sel')).toBe(true);
      expect(names()[1].getAttribute('aria-pressed')).toBe('true');
      expect(names()[0].classList.contains('sel')).toBe(false);
      expect(cols(0).find((c) => c.getAttribute('data-model') === Q)!.querySelector('.cn')!.classList.contains('sel')).toBe(true);

      names()[1].click();
      await settle();
      expect(names()[1].classList.contains('sel')).toBe(false);

      await click(mark('l2:generate-code'));
      expect(names()[0].classList.contains('sel')).toBe(true);
    });

    it('hiding a model removes its marks and column but keeps counting for "Mejor", and says nothing new about it', async () => {
      await render();
      const box = legendItems()[0].querySelector<HTMLInputElement>('input[type="checkbox"]')!;
      box.click();
      await wait(80);
      await settle();

      expect(box.checked).toBe(false);
      expect(legendItems()[0].classList.contains('off')).toBe(true);
      expect(marks().filter((m) => m.getAttribute('data-m') === '0')).toHaveLength(0);
      expect(marks()).toHaveLength(6);
      expect(cols(0).map((c) => c.getAttribute('data-model'))).toEqual([Q]);
      // The hidden model still wins the stage (S4), and the sentence is the same.
      expect(verdict(0)).toBe('Mejor: llama3.2:3b · 1.8 s · n=4');
      // The Bitácora lists only visible observations; the stage tables keep every model.
      expect(logRows().every((r) => !text(r).includes(L))).toBe(true);
      expect(text(dataTables()[0].querySelector('tbody tr'))).toContain(L);
      expect(text(liveRegion())).toContain('llama3.2:3b oculto');
    });

    it('closes the pinned tooltip of a mark whose model gets hidden', async () => {
      await render();
      await click(mark('l1:generate-code'));
      expect(tip()).not.toBeNull();
      legendItems()[0].querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
      await wait(80);
      await settle();
      expect(tip()).toBeNull();
    });

    it('says so in the Bitácora when every model is hidden', async () => {
      await render();
      for (const item of legendItems()) {
        item.querySelector<HTMLInputElement>('input[type="checkbox"]')!.click();
      }
      await wait(80);
      await settle();
      expect(marks()).toHaveLength(0);
      expect(text(root.querySelector('.dbit tbody'))).toContain('Todos los modelos están ocultos. Activá uno en la leyenda.');
    });
  });

  describe('answer sentence', () => {
    it('reads "Mejor: <modelo> · <mediana> · n=<n>" per stage, or why there is no winner', async () => {
      await render();
      expect(verdict(0)).toBe('Mejor: llama3.2:3b · 1.8 s · n=4');
      expect(verdict(1)).toBe('Sin ganador: pocas ejecuciones (n<3)');
      expect(bands()[0].querySelector('.verdict')!.textContent).not.toContain('Más rápido');
    });

    it('says "Sin ganador: ninguno llega a 80 % completadas" when some model has n ≥ 3 but none completes 80 %', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');
      expect(verdict(0)).toBe('Sin ganador: ninguno llega a 80 % completadas');
    });

    it('adds a gray clause when a faster model with n ≥ 3 was excluded for completing under 80 %', async () => {
      await render([
        run('c1', 'dev', L, 1, [['C', 1000], ['C', 500]]),
        run('c2', 'dev', L, 2, [['C', 1100], ['C', 500]]),
        run('c3', 'dev', L, 3, [['C', 1200], ['C', 500]]),
        run('c4', 'dev', L, 4, [['F', 300], ['C', 500]]),
        run('k1', 'dev', Q, 5, [['C', 2000], ['C', 600]]),
        run('k2', 'dev', Q, 6, [['C', 2100], ['C', 600]]),
        run('k3', 'dev', Q, 7, [['C', 2200], ['C', 600]]),
      ]);
      expect(verdict(0)).toBe('Mejor: qwen3:8b · 2.1 s · n=3 · llama3.2:3b es más rápido, pero completa <80 %');
      const clause = bands()[0].querySelector('.verdict .excl')!;
      expect(text(clause)).toContain('llama3.2:3b es más rápido, pero completa <80 %');
      // Review stage: llama is faster and eligible, so it simply wins, with no clause.
      expect(verdict(1)).toBe('Mejor: llama3.2:3b · 500 ms · n=4');
    });

    it('is part of the accessible name of each chart', async () => {
      await render();
      expect(charts()[0].getAttribute('aria-label')).toContain('Etapa 1, Generar código');
      expect(charts()[0].getAttribute('aria-label')).toContain('Mejor: llama3.2:3b · 1.8 s · n=4');
      expect(charts()[0].getAttribute('role')).toBe('group');
    });
  });

  describe('view "Por modelo"', () => {
    it('draws one full-width band per stage with its h2 and a chart', async () => {
      await render();
      expect(bands()).toHaveLength(2);
      expect(bands().map((b) => text(b.querySelector('h2')))).toEqual(['1. Generar código', '2. Code review']);
      expect(bands().every((b) => b.getAttribute('aria-labelledby') === b.querySelector('h2')!.id)).toBe(true);
      expect(charts()).toHaveLength(2);
    });

    it('draws a column per model with its name, n under it and the shared Y axis (unit only on the top tick)', async () => {
      await render();
      expect(cols(0).map((c) => [text(c.querySelector('.cn')), text(c.querySelector('.nn'))])).toEqual([
        [L, 'n=4'],
        [Q, 'n=3'],
      ]);
      const ticks = Array.from(bands()[0].querySelectorAll('text.ytick')).map(text);
      expect(ticks.length).toBeGreaterThan(2);
      expect(ticks.filter((t) => /s$/.test(t))).toHaveLength(1);
      expect(ticks[ticks.length - 1]).toMatch(/ s$/);
    });

    it('draws one mark per observation: shape of its model, ✕ for failed and a hollow □ for cancelled', async () => {
      await render();

      expect(marks()).toHaveLength(14);
      expect(marks(0)).toHaveLength(7);
      expect(marks(1)).toHaveLength(7);
      expect(mark('l1:generate-code').getAttribute('data-m')).toBe('0');
      expect(mark('l1:generate-code').querySelector('circle')).not.toBeNull();
      expect(mark('q1:generate-code').getAttribute('data-m')).toBe('1');
      expect(mark('q1:generate-code').querySelector('rect.glyph')).not.toBeNull();
      expect(mark('l3:review-code').getAttribute('data-st')).toBe('F');
      expect(mark('l3:review-code').querySelector('path')).not.toBeNull();
      expect(mark('l0:review-code').getAttribute('data-st')).toBe('X');
      expect(mark('l0:review-code').querySelector('rect.glyph')!.getAttribute('fill')).toBe('none');
    });

    it('keeps every point inside the column of its model, with a jitter that is stable between renders', async () => {
      await render();
      const xs = () => Object.fromEntries(marks(0).map((m) => [m.getAttribute('data-k'), markX(m)]));
      const first = xs();
      const llama = marks(0).filter((m) => m.getAttribute('data-m') === '0').map(markX);
      const qwen = marks(0).filter((m) => m.getAttribute('data-m') === '1').map(markX);
      expect(Math.max(...llama)).toBeLessThan(Math.min(...qwen));
      expect(new Set(llama).size).toBeGreaterThan(1);

      await showTime();
      toggle('Por modelo').click();
      await wait(80);
      await settle();
      expect(xs()).toEqual(first);
    });

    it('names each mark with model, stage, date, duration, status and run', async () => {
      await render();
      const label = mark('l3:review-code').getAttribute('aria-label')!;
      expect(label).toContain('llama3.2:3b');
      expect(label).toContain('Code review');
      expect(label).toContain('100 ms');
      expect(label).toContain('error');
      expect(label).toContain('ejecución l3');
      expect(mark('l1:generate-code').getAttribute('role')).toBe('button');
    });

    it('draws a median bar with its value for each model with n ≥ 3, and the amber "Mejor" label on the winner only', async () => {
      await render();
      const bars = bands()[0].querySelectorAll('line.mb');
      expect(bars).toHaveLength(2);
      expect(text(bars[0].querySelector('title'))).toBe('Mediana de llama3.2:3b en Generar código: 1.8 s, n=4');
      expect(Array.from(bands()[0].querySelectorAll('text.ml')).map(text)).toEqual(['1.8 s', '5.0 s']);
      expect(Array.from(bands()[0].querySelectorAll('text.mej')).map(text)).toEqual(['Mejor']);
      expect(text(cols(0)[0].querySelector('.tag tspan'))).toBe('Mejor');
      expect(text(cols(0)[1].querySelector('.tag tspan'))).toBe('');
    });

    it('draws models with n < 3 hollow and dim with an "n<3" label, and no median bar', async () => {
      await render();
      expect(bands()[1].querySelectorAll('line.mb')).toHaveLength(0);
      expect(cols(1).map((c) => text(c.querySelector('.tag tspan')))).toEqual(['n<3', 'n<3']);
      const done = mark('l1:review-code');
      expect(done.classList.contains('dim')).toBe(true);
      expect(done.querySelector('circle')!.getAttribute('fill')).toBe('none');
      // A model with n ≥ 3 keeps solid marks.
      expect(mark('l1:generate-code').classList.contains('dim')).toBe(false);
      expect(mark('l1:generate-code').querySelector('circle')!.getAttribute('fill')).toBe('currentColor');
    });

    it('labels a model with n ≥ 3 but under 80 % completion with a gray "<80 %"', async () => {
      await render();
      await choose(periodSelect(), 'all');
      // review stage, qwen: n=3 of 4 (75 %); llama n=2.
      expect(cols(1).map((c) => text(c.querySelector('.tag tspan')))).toEqual(['n<3', '<80 %']);
      expect(bands()[1].querySelectorAll('text.mej')).toHaveLength(0);
    });
  });

  describe('view "En el tiempo"', () => {
    it('switches in place, keeps the marks and the sentences, and announces the change', async () => {
      await render();
      const before = marks().map((m) => m.getAttribute('data-k'));
      await showTime();

      expect(toggle('En el tiempo').getAttribute('aria-pressed')).toBe('true');
      expect(toggle('Por modelo').getAttribute('aria-pressed')).toBe('false');
      expect(bands()).toHaveLength(2);
      expect(marks()).toHaveLength(14);
      expect(marks().map((m) => m.getAttribute('data-k')).sort()).toEqual([...before].sort());
      expect(root.querySelectorAll('g.col')).toHaveLength(0);
      expect(verdict(0)).toBe('Mejor: llama3.2:3b · 1.8 s · n=4');
      expect(text(liveRegion())).toBe('Vista en el tiempo.');
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(charts()[0].getAttribute('aria-label')).toContain('a lo largo del tiempo');

      toggle('Por modelo').click();
      await wait(80);
      await settle();
      expect(text(liveRegion())).toBe('Vista por modelo.');
      expect(cols(0)).toHaveLength(2);
    });

    it('draws a time axis, a median tick per model with n ≥ 3 at the right, and orders marks by time', async () => {
      await render();
      await showTime();
      expect(bands()[0].querySelectorAll('.xaxis text').length).toBeGreaterThan(1);
      const ticks = bands()[0].querySelectorAll('line.tk');
      expect(ticks).toHaveLength(2);
      expect(text(ticks[0].querySelector('title'))).toBe('Mediana de llama3.2:3b en Generar código: 1.8 s, n=4');
      expect(bands()[1].querySelectorAll('line.tk')).toHaveLength(0);
      expect(keys(0)).toEqual([
        'l0:generate-code',
        'q3:generate-code',
        'q2:generate-code',
        'q1:generate-code',
        'l3:generate-code',
        'l2:generate-code',
        'l1:generate-code',
      ]);
      // Older observations are further left.
      expect(markX(mark('l0:generate-code'))).toBeLessThan(markX(mark('l1:generate-code')));
    });
  });

  describe('tooltip', () => {
    it('opens on hover with model, stage, run link, date and time, duration and status', async () => {
      await render();
      expect(tip()).toBeNull();
      await hover('l3:review-code');

      const box = tip()!;
      expect(box.getAttribute('role')).toBe('group');
      expect(box.getAttribute('aria-label')).toBe('Detalle de la observación');
      const content = text(box);
      expect(content).toContain('llama3.2:3b');
      expect(content).toContain('Code review');
      expect(content).toContain('100 ms');
      expect(content).toContain('✕');
      expect(content).toContain('Error');
      expect(content).toContain(formatDateTime(NOW - 3 * DAY));
      const link = box.querySelector<HTMLAnchorElement>('a')!;
      expect(link.getAttribute('href')).toBe('/historial/l3');
      expect(text(link)).toBe('#l3');
      // Completed and cancelled use ✓ and □ with the word.
      await hover('l1:generate-code');
      expect(text(tip())).toContain('✓');
      expect(text(tip())).toContain('Completado');
      await hover('l0:review-code');
      expect(text(tip())).toContain('□');
      expect(text(tip())).toContain('Cancelado');
    });

    it('opens on keyboard focus too, right after the plot of its band so Tab reaches its link', async () => {
      await render();
      mark('l2:generate-code').focus();
      await settle();
      expect(tip()).not.toBeNull();
      expect(tip()!.previousElementSibling).toBe(bands()[0].querySelector('.plot'));
      expect(tip()!.querySelector('a')!.getAttribute('tabindex')).not.toBe('-1');
      expect(text(tip())).toContain('2.0 s');
    });

    it('closes when the pointer leaves and nothing else holds it', async () => {
      await render();
      await hover('l1:generate-code');
      mark('l1:generate-code').dispatchEvent(new MouseEvent('mouseleave'));
      await wait(250);
      await settle();
      expect(tip()).toBeNull();
    });

    it('is placed above the mark when there is room and below near the top edge, inside the viewport', async () => {
      await render();
      const m = mark('l1:generate-code');
      vi.spyOn(m, 'getBoundingClientRect').mockReturnValue(new DOMRect(500, 300, 10, 10));
      await hover('l1:generate-code');
      await settle();
      expect(tip()!.classList.contains('above')).toBe(true);
      expect(tip()!.classList.contains('below')).toBe(false);

      const high = mark('l2:generate-code');
      vi.spyOn(high, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 10, 10));
      await hover('l2:generate-code');
      await settle();
      expect(tip()!.classList.contains('below')).toBe(true);
      expect(tip()!.classList.contains('above')).toBe(false);
      expect(parseFloat(tip()!.style.left)).toBeGreaterThanOrEqual(8);
      expect(parseFloat(tip()!.style.top)).toBeGreaterThanOrEqual(8);
    });

    it('Enter pins it (aria-pressed) and it stays after the pointer or focus leave; Escape closes it', async () => {
      await render();
      const m = mark('l1:generate-code');
      m.focus();
      await settle();
      press(m, 'Enter');
      await settle();
      expect(m.getAttribute('aria-pressed')).toBe('true');

      m.dispatchEvent(new MouseEvent('mouseleave'));
      m.blur();
      await wait(250);
      await settle();
      expect(tip()).not.toBeNull();

      escape();
      await settle();
      expect(tip()).toBeNull();
      expect(m.getAttribute('aria-pressed')).toBe('false');
    });

    it('Escape from inside the tooltip returns focus to the mark', async () => {
      await render();
      const m = mark('l2:generate-code');
      m.focus();
      await settle();
      tip()!.querySelector<HTMLAnchorElement>('a')!.focus();
      await settle();
      expect(tip()).not.toBeNull();

      escape();
      await settle();
      expect(tip()).toBeNull();
      expect(document.activeElement).toBe(m);
    });

    it('a click outside unpins it', async () => {
      await render();
      await click(mark('l1:generate-code'));
      expect(tip()).not.toBeNull();
      await click(root.querySelector('footer.status')!);
      expect(tip()).toBeNull();
    });

    it('has no tooltip in the empty period', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');
      await choose(periodSelect(), '7d');
      expect(tip()).toBeNull();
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
        'l3:generate-code',
        'l2:generate-code',
        'l1:generate-code',
        'q3:generate-code',
        'q2:generate-code',
        'q1:generate-code',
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
      expect(document.activeElement).toBe(mark('q1:generate-code'));

      press(document.activeElement!, 'ArrowRight');
      await settle();
      expect(document.activeElement).toBe(mark('q1:generate-code'));
    });

    it('jumps between bands with Up/Down to the closest observation in time', async () => {
      await render();
      mark('q2:generate-code').focus();
      await settle();

      press(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement).toBe(mark('q2:review-code'));
      expect(text(tip())).toContain('Code review');

      press(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement).toBe(mark('q2:review-code'));

      press(document.activeElement!, 'ArrowUp');
      await settle();
      expect(document.activeElement).toBe(mark('q2:generate-code'));
    });

    it('navigates the same way in the "En el tiempo" view', async () => {
      await render();
      await showTime();
      mark('l1:generate-code').focus();
      await settle();
      press(document.activeElement!, 'ArrowLeft');
      await settle();
      expect(document.activeElement).toBe(mark('l2:generate-code'));
      press(document.activeElement!, 'End');
      await settle();
      expect(document.activeElement).toBe(mark('l1:generate-code'));
    });

    it('ignores other keys', async () => {
      await render();
      mark('l1:generate-code').focus();
      const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
      mark('l1:generate-code').dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });
  });

  describe('"Ver datos"', () => {
    it('is a real <details>, closed by default, under the bands', async () => {
      await render();
      expect(details().open).toBe(false);
      expect(text(details().querySelector('summary'))).toBe('Ver datos');
      expect(root.querySelector('.bands')!.compareDocumentPosition(details())).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
    });

    it('has one table per stage with model, n, median, quartiles, range and completion, units in the header', async () => {
      await render();
      expect(dataTables().map((t) => text(t.querySelector('caption')))).toEqual(['1. Generar código', '2. Code review']);
      expect(Array.from(dataTables()[0].querySelectorAll('thead th')).map(text)).toEqual([
        'Modelo',
        'n',
        'Mediana (s)',
        'p25–p75 (s)',
        'mín–máx (s)',
        '% completadas',
      ]);
      const rows = (i: number) =>
        Array.from(dataTables()[i].querySelectorAll('tbody tr')).map((r) => Array.from((r as HTMLTableRowElement).cells).map(text));
      expect(rows(0)).toEqual([
        [L, '4', '1.8', '1.4–2.3', '1.0–3.0', '100 %'],
        [Q, '3', '5.0', '4.5–5.5', '4.0–6.0', '100 %'],
      ]);
      // n < 3: dashes instead of statistics, the completion stays.
      expect(rows(1)).toEqual([
        [L, '2', '—', '—', '—', '50 %'],
        [Q, '2', '—', '—', '—', '67 %'],
      ]);
    });

    it('lists the 7 latest observations in the Bitácora as links to their run, with a caption and the count', async () => {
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
      const table = root.querySelector('.dbit table')!;
      expect(text(table.querySelector('caption'))).toContain('Últimas observaciones');
      expect(Array.from(table.querySelectorAll('thead th')).map(text)).toEqual([
        'Fecha',
        'Ejecución',
        'Etapa',
        'Modelo',
        'Duración',
        'Estado',
      ]);
      expect(text(root.querySelector('.dbit h2'))).toBe('Bitácora');
      expect(text(root.querySelector('.dbit .count'))).toBe('7 de 14');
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
      expect(text(root.querySelector('.bands'))).toContain('Cargando observaciones…');
      expect(root.querySelector('.bands')!.getAttribute('aria-busy')).toBe('true');
      expect(charts()).toHaveLength(0);
      expect(status()).toBe('Cargando…');
      expect(text(details())).toContain('Cargando…');
      http.expectOne('/api/runs').flush(RUNS);
      await settle();
      expect(charts()).toHaveLength(2);
    });

    it('shows an error with a retry that asks the store to refresh again', async () => {
      await render('error');
      expect(text(root.querySelector('.bands'))).toContain('No se pudieron cargar las observaciones');
      expect(charts()).toHaveLength(0);

      button('Reintentar')!.click();
      await settle();
      http.expectOne('/api/runs').flush(RUNS);
      await settle();

      expect(text(root.querySelector('.bands'))).not.toContain('No se pudieron');
      expect(marks()).toHaveLength(14);
    });

    it('shows "Todavía no hay ejecuciones" with a link to the workbench when there are no runs at all', async () => {
      await render([]);
      expect(text(root.querySelector('.bands'))).toContain('Todavía no hay ejecuciones');
      expect(root.querySelector<HTMLAnchorElement>('.bands a')!.getAttribute('href')).toBe('/');
      expect(charts()).toHaveLength(0);
      expect(status()).toBe('0 ejec.');
    });

    it('treats runs without steps as having no observations', async () => {
      await render([{ ...RUNS[0], steps: undefined }]);
      expect(text(root.querySelector('.bands'))).toContain('Todavía no hay ejecuciones');
    });

    it('shows the empty period state with the date of the last run and a way to widen it', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');
      await choose(periodSelect(), '7d');

      expect(charts()).toHaveLength(0);
      const plot = text(root.querySelector('.bands'));
      expect(plot).toContain('Sin ejecuciones de Corrección de bugs en los últimos 7 días');
      expect(plot).toContain(`La última fue el ${formatDayYear(NOW - 10 * DAY)}`);
      expect(text(details())).toContain('Sin observaciones en los últimos 7 días');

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
      expect(text(root.querySelector('.bands'))).toContain('Todavía no hay ejecuciones de Corrección de bugs');
    });

    it('handles the small-sample case: every model under n = 3 gets "Sin ganador" and hollow marks', async () => {
      await render([
        run('s1', 'dev', L, 1, [['C', 1000], ['C', 800]]),
        run('s2', 'dev', L, 2, [['C', 2000], ['C', 900]]),
        run('s3', 'dev', Q, 3, [['C', 4000], ['C', 1000]]),
      ]);
      expect(verdict(0)).toBe('Sin ganador: pocas ejecuciones (n<3)');
      expect(verdict(1)).toBe('Sin ganador: pocas ejecuciones (n<3)');
      expect(cols(0).map((c) => text(c.querySelector('.tag tspan')))).toEqual(['n<3', 'n<3']);
      expect(marks().every((m) => m.classList.contains('dim'))).toBe(true);
      expect(root.querySelectorAll('line.mb')).toHaveLength(0);
    });

    it('keeps the last list and says so when a later refresh fails', async () => {
      await render();
      const refresh = fixture.componentInstance.store.refreshHistory();
      http.expectOne('/api/runs').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
      await refresh;
      await settle();
      expect(marks()).toHaveLength(14);
      expect(text(root.querySelector('.bands'))).not.toContain('No se pudieron cargar');
      expect(text(root.querySelector('main'))).toContain('No se pudo actualizar');
    });
  });
});
