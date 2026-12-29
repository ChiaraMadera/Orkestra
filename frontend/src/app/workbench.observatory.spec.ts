import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { CLOCK } from './core/utils/clock';
import { formatDateTime, formatDayYear } from './core/utils/observatory';

/**
 * T10b (S4, S6, S8, S12, L15): the `/observatorio` page as one reading column (artboard 02). The
 * filters as an editable sentence, one block per stage with its answer sentence and one "carrera" per
 * model (bar to the median, a point per step, trend line and completion rate), the tooltip, "Ver datos"
 * (tables and Bitácora folded under a `<details>`), keyboard navigation and the loading / error /
 * empty states.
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
  const filters = () => root.querySelector<HTMLFormElement>('form.ask')!;
  const pipelineSelect = () => root.querySelector<HTMLSelectElement>('#obs-pipeline')!;
  const periodSelect = () => root.querySelector<HTMLSelectElement>('#obs-period')!;
  const stages = () => Array.from(root.querySelectorAll<HTMLElement>('app-observatory-stage section'));
  const races = (stage?: number) =>
    Array.from((stage === undefined ? root : stages()[stage]).querySelectorAll<HTMLElement>('app-observatory-race'));
  /** The row of `model` in stage `stage`. */
  const race = (stage: number, model: string) => races(stage).find((r) => text(r.querySelector('.mn')) === model)!;
  const marks = (stage?: number) =>
    Array.from((stage === undefined ? root : stages()[stage]).querySelectorAll<HTMLButtonElement>('button.mk'));
  const mark = (id: string) => root.querySelector<HTMLButtonElement>(`button.mk[data-k="${id}"]`)!;
  const answer = (stage: number) => text(stages()[stage].querySelector('.answer'));
  const tip = () => root.querySelector<HTMLElement>('.tip');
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
  const hover = async (id: string) => {
    mark(id).dispatchEvent(new MouseEvent('mouseenter'));
    await settle();
  };
  const click = async (el: Element) => {
    el.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await settle();
  };

  describe('route', () => {
    it('renders with its title, an h1 for assistive technology only (.sr-only) and the skip link on it', async () => {
      await render();

      expect(router.url).toBe('/observatorio');
      expect(document.title).toBe('Observatorio | Orkestra');
      expect(text(heading())).toBe('Observatorio');
      expect(heading()!.classList.contains('sr-only')).toBe(true);
      expect(heading()!.classList.contains('visually-hidden')).toBe(false);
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

    it('has exactly one live region (the app\'s), also with the tooltip open', async () => {
      await render();
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(root.querySelector('[role="status"], [role="alert"]')).toBeNull();
      await click(mark('l1:generate-code'));
      expect(tip()).not.toBeNull();
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      expect(root.querySelector('[role="status"], [role="alert"]')).toBeNull();
    });

    it('is one column: the filters, the stages and "Ver datos" inside the main, with no side panels, toolbar or status line', async () => {
      await render();
      expect(root.querySelectorAll('aside')).toHaveLength(0);
      const main = root.querySelector('main')!;
      expect(main.getAttribute('aria-labelledby')).toBe('observatory-heading');
      // Shares the reading column of the Workbench (a class from styles.css, not a copy of its numbers).
      expect(main.classList.contains('reading-column')).toBe(true);
      for (const el of [filters(), stages()[0], stages()[1], details()]) {
        expect(main.contains(el)).toBe(true);
      }
      expect(root.querySelector('footer.status, .tool, .legend, .seg')).toBeNull();
      expect(root.querySelector('.in-column-nav, nav.qnav')).toBeNull();
    });
  });

  describe('filter sentence', () => {
    it('is one form with two real selects: the stages of each pipeline as a path, and the period as words', async () => {
      await render();
      expect(filters().getAttribute('aria-label')).toBe('Filtros');
      expect(filters().querySelectorAll('select')).toHaveLength(2);
      expect(Array.from(pipelineSelect().options).map((o) => o.textContent!.trim())).toEqual([
        'Generar código → Code review',
        'Diagnóstico',
      ]);
      // The display name stays reachable as the option's title.
      expect(Array.from(pipelineSelect().options).map((o) => o.title)).toEqual(['Pipeline de Desarrollo', 'Corrección de bugs']);
      expect(pipelineSelect().value).toBe('dev');
      expect(periodSelect().value).toBe('30d');
      expect(Array.from(periodSelect().options).map((o) => [o.value, o.textContent!.trim()])).toEqual([
        ['7d', 'últimos 7 días'],
        ['30d', 'últimos 30 días'],
        ['all', 'todo el historial'],
      ]);
    });

    it('draws the selects as quiet underlined text: the shared .quiet-select wrapper and a "·" between them', async () => {
      await render();
      expect(filters().querySelectorAll('.quiet-select select')).toHaveLength(2);
      expect(text(filters())).toContain('·');
      expect(filters().querySelector('.sep')!.getAttribute('aria-hidden')).toBe('true');
    });

    it('gives both selects an accessible name through visually hidden labels', async () => {
      await render();
      expect(text(pipelineSelect().labels![0])).toBe('Pipeline');
      expect(text(periodSelect().labels![0])).toBe('Período');
      expect(pipelineSelect().labels![0].classList.contains('sr-only')).toBe(true);
      expect(periodSelect().labels![0].classList.contains('sr-only')).toBe(true);
    });

    it('recomputes the points and the rows when the period changes', async () => {
      await render();

      await choose(periodSelect(), '7d');
      expect(marks()).toHaveLength(12);
      expect(races(0).map((r) => text(r.querySelector('.mn')))).toEqual([L, Q]);

      await choose(periodSelect(), 'all');
      expect(marks()).toHaveLength(16);
      // q0 gives qwen n=3 in the review stage, but 3 of its 4 steps completed (75 %): no winner.
      expect(answer(1)).toBe('Sin ganador: ninguno llega a 80 % completadas');
    });

    it('recomputes everything when the pipeline changes', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');

      expect(stages()).toHaveLength(1);
      expect(races()).toHaveLength(1);
      expect(marks()).toHaveLength(4);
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

  describe('answer sentence of a stage', () => {
    it('reads "Mejor: <modelo> · <mediana> · n=<n>" per stage, or why there is no winner', async () => {
      await render();
      expect(answer(0)).toBe('Mejor: llama3.2:3b · 1.8 s · n=4');
      expect(answer(1)).toBe('Sin ganador: pocas ejecuciones (n<3)');
      expect(stages()[0].querySelector('.answer')!.textContent).not.toContain('Más rápido');
    });

    it('shows each stage as its number and name, labelled by its h2', async () => {
      await render();
      expect(stages().map((s) => text(s.querySelector('h2')))).toEqual(['1Generar código', '2Code review']);
      expect(stages().every((s) => s.getAttribute('aria-labelledby') === s.querySelector('h2')!.id)).toBe(true);
    });

    it('says "Sin ganador: ninguno llega a 80 % completadas" when some model has n ≥ 3 but none completes 80 %', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');
      expect(answer(0)).toBe('Sin ganador: ninguno llega a 80 % completadas');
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
      expect(answer(0)).toBe('Mejor: qwen3:8b · 2.1 s · n=3 · llama3.2:3b es más rápido, pero completa <80 %');
      expect(text(stages()[0].querySelector('.answer .excl'))).toContain('llama3.2:3b es más rápido, pero completa <80 %');
      // Review stage: llama is faster and eligible, so it simply wins, with no clause.
      expect(answer(1)).toBe('Mejor: llama3.2:3b · 500 ms · n=4');
      expect(stages()[1].querySelector('.excl')).toBeNull();
    });

    it('tags the winning row "mejor" (never "más rápido") and no other row', async () => {
      await render();
      expect(Array.from(root.querySelectorAll('.win')).map(text)).toEqual(['mejor']);
      expect(race(0, L).querySelector('.win')).not.toBeNull();
      expect(race(0, Q).querySelector('.win')).toBeNull();
      expect(text(race(0, L).querySelector('.sub'))).toBe('n=4 · mejor');
      expect(root.textContent).not.toContain('más rápido');
    });

    it('does not tag any row when there is no winner', async () => {
      await render();
      expect(stages()[1].querySelector('.win')).toBeNull();
    });
  });

  describe('races (one row per model)', () => {
    it('draws one row per model, best first, with its name, shape glyph and n under it', async () => {
      await render();
      expect(races()).toHaveLength(4);
      expect(races(0).map((r) => [text(r.querySelector('.mn')), text(r.querySelector('.sub'))])).toEqual([
        [L, 'n=4 · mejor'],
        [Q, 'n=3'],
      ]);
      expect(races(0)[0].getAttribute('data-m')).toBe('0');
      expect(races(0)[1].getAttribute('data-m')).toBe('1');
      expect(races(0)[0].querySelector('app-model-glyph circle')).not.toBeNull();
      expect(races(0)[1].querySelector('app-model-glyph rect')).not.toBeNull();
    });

    it('shows n as completed/observed when they differ', async () => {
      await render();
      // Review stage: llama 2 completed of 4 observed, qwen 2 of 3 (rows with the most observations first).
      expect(races(1).map((r) => [text(r.querySelector('.mn')), text(r.querySelector('.sub'))])).toEqual([
        [L, 'n=2/4'],
        [Q, 'n=2/3'],
      ]);
    });

    it('names each track with model, stage, count and median (or n<3)', async () => {
      await render();
      expect(race(0, L).querySelector('.track')!.getAttribute('aria-label')).toBe('llama3.2:3b en Generar código: 4 ejecuciones, mediana 1.8 s');
      expect(race(1, L).querySelector('.track')!.getAttribute('aria-label')).toBe('llama3.2:3b en Code review: 4 ejecuciones, n<3');
    });

    it('draws a shared 0–N s axis per stage with the unit only on the last tick', async () => {
      await render();
      const ticks = Array.from(stages()[0].querySelectorAll('.axis .tick')).map(text);
      expect(ticks).toEqual(['0', '1', '2', '3', '4', '5', '6 s']);
      expect(ticks.filter((t) => /s$/.test(t))).toHaveLength(1);
      // The review stage has its own scale (its longest step is 1.1 s).
      expect(Array.from(stages()[1].querySelectorAll('.axis .tick')).map(text)).toEqual(['0', '0.2', '0.4', '0.6', '0.8', '1', '1.2 s']);
    });

    it('draws a bar from 0 to the median with its value, for each model with n ≥ 3', async () => {
      await render();
      const bar = (model: string) => race(0, model).querySelector<HTMLElement>('.bar')!;
      expect(parseFloat(bar(L).style.width)).toBeCloseTo((1750 / 6000) * 100, 1);
      expect(parseFloat(bar(Q).style.width)).toBeCloseTo((5000 / 6000) * 100, 1);
      expect(text(race(0, L).querySelector('.mlab'))).toBe('1.8 s');
      expect(text(race(0, Q).querySelector('.mlab'))).toBe('5.0 s');
      expect(race(0, L).querySelectorAll('.med')).toHaveLength(1);
      // A model that is eligible has a solid bar.
      expect(bar(L).classList.contains('hollow')).toBe(false);
    });

    it('draws the bar of a model with n ≥ 3 but under 80 % hollow, still with its median', async () => {
      await render();
      await choose(periodSelect(), 'all');
      const bar = race(1, Q).querySelector<HTMLElement>('.bar')!;
      expect(bar.classList.contains('hollow')).toBe(true);
      expect(text(race(1, Q).querySelector('.mlab'))).toBe('1.1 s');
    });

    it('draws one point per observation on the shared scale, the shape of its model', async () => {
      await render();
      expect(marks()).toHaveLength(14);
      expect(marks(0)).toHaveLength(7);
      expect(marks(1)).toHaveLength(7);
      expect(race(0, L).querySelectorAll('button.mk')).toHaveLength(4);
      expect(race(0, Q).querySelectorAll('button.mk')).toHaveLength(3);
      expect(mark('l1:generate-code').querySelector('circle')).not.toBeNull();
      expect(mark('q1:generate-code').querySelector('svg rect.sh')).not.toBeNull();
      // 1.0 s and 3.0 s on a 0–6 s axis.
      expect(parseFloat(mark('l1:generate-code').style.left)).toBeCloseTo((1000 / 6000) * 100, 1);
      expect(parseFloat(mark('l3:generate-code').style.left)).toBeCloseTo((3000 / 6000) * 100, 1);
    });

    it('marks ✕ red for failed and a hollow □ for cancelled', async () => {
      await render();
      const failed = mark('l3:review-code');
      expect(failed.getAttribute('data-st')).toBe('F');
      expect(failed.querySelector('path.x')).not.toBeNull();
      const cancelled = mark('l0:review-code');
      expect(cancelled.getAttribute('data-st')).toBe('X');
      expect(cancelled.querySelector('rect.cx')).not.toBeNull();
      expect(cancelled.querySelector('path.x')).toBeNull();
      expect(mark('l1:generate-code').getAttribute('data-st')).toBe('C');
    });

    it('stacks crowded points on different levels of the row line, deterministically', async () => {
      await render([
        run('d1', 'dev', L, 1, [['C', 1000], ['C', 800]]),
        run('d2', 'dev', L, 2, [['C', 1005], ['C', 800]]),
        run('d3', 'dev', L, 3, [['C', 1010], ['C', 800]]),
        run('d4', 'dev', L, 4, [['C', 1015], ['C', 800]]),
      ]);
      const tops = marks(0).map((m) => parseFloat(m.style.top));
      expect(new Set(tops).size).toBeGreaterThan(1);
      // Same input, same positions.
      await choose(periodSelect(), 'all');
      await choose(periodSelect(), '30d');
      expect(marks(0).map((m) => parseFloat(m.style.top))).toEqual(tops);
    });

    it('names each point with model, stage, date, duration, status and run', async () => {
      await render();
      const label = mark('l3:review-code').getAttribute('aria-label')!;
      expect(label).toContain('llama3.2:3b');
      expect(label).toContain('Code review');
      expect(label).toContain('100 ms');
      expect(label).toContain('error');
      expect(label).toContain('ejecución l3');
      expect(mark('l1:generate-code').tagName).toBe('BUTTON');
    });

    it('draws a model with n < 3 hollow and dim, with "n<3" and no median bar', async () => {
      await render();
      for (const model of [L, Q]) {
        const row = race(1, model);
        expect(row.querySelector('.bar')).toBeNull();
        expect(row.querySelector('.med')).toBeNull();
        expect(text(row.querySelector('.mlab'))).toBe('n<3');
        expect(row.querySelector('.mlab')!.classList.contains('dim')).toBe(true);
        expect(row.querySelector('app-model-glyph circle, app-model-glyph rect')!.getAttribute('fill')).toBe('var(--bg-canvas)');
      }
      expect(mark('l1:review-code').classList.contains('hollow')).toBe(true);
      // A model with n ≥ 3 keeps solid points.
      expect(mark('l1:generate-code').classList.contains('hollow')).toBe(false);
      expect(race(0, L).querySelector('app-model-glyph circle')!.getAttribute('fill')).toBe('currentColor');
    });
  });

  describe('trend and completion', () => {
    it('draws a trend line per row and shows its change in seconds when there are 4 completed steps', async () => {
      await render();
      expect(root.querySelectorAll('app-observatory-sparkline svg')).toHaveLength(4);
      // llama, Generar código: 1.5, 3.0 | 2.0, 1.0 s in time order → 1.5 − 2.25 = −0.75 s.
      const delta = race(0, L).querySelector('.dl')!;
      expect(text(delta)).toBe('−0.8 s');
      expect(delta.getAttribute('title')).toBe('Cambio: mediana reciente menos mediana anterior');
      expect(race(0, L).querySelector('app-observatory-sparkline polyline')).not.toBeNull();
      expect(race(0, L).querySelector('app-observatory-sparkline svg')!.getAttribute('aria-label')).toBe(
        'Evolución de llama3.2:3b en Generar código: la mediana cambia −0.8 s',
      );
    });

    it('shows "—" with the minimum in its title when a model has fewer than 4 completed steps (3 → "—")', async () => {
      await render();
      // qwen has exactly 3 completed steps in Generar código: just below the boundary.
      const delta = race(0, Q).querySelector('.dl')!;
      expect(text(delta)).toBe('—');
      expect(delta.getAttribute('title')).toBe('Hacen falta al menos 4 pasos completados');
      expect(race(0, Q).querySelector('app-observatory-sparkline svg')!.getAttribute('aria-label')).toContain('datos insuficientes');
    });

    it('shows the change for the 4th completed step: 3 gives "—", 4 gives a number', async () => {
      await render([
        run('t1', 'dev', L, 4, [['C', 4000], ['C', 800]]),
        run('t2', 'dev', L, 3, [['C', 3000], ['C', 800]]),
        run('t3', 'dev', L, 2, [['C', 2000], ['C', 800]]),
      ]);
      expect(text(race(0, L).querySelector('.dl'))).toBe('—');
      await render([
        run('t0', 'dev', L, 5, [['C', 5000], ['C', 800]]),
        run('t1', 'dev', L, 4, [['C', 4000], ['C', 800]]),
        run('t2', 'dev', L, 3, [['C', 3000], ['C', 800]]),
        run('t3', 'dev', L, 2, [['C', 2000], ['C', 800]]),
      ]);
      expect(text(race(0, L).querySelector('.dl'))).toBe('−2.0 s');
    });

    it('draws a dashed trend line with hollow points for a model with n < 3', async () => {
      await render();
      const spark = race(1, L).querySelector('app-observatory-sparkline')!;
      expect(spark.querySelector('polyline.dashed')).not.toBeNull();
      expect(spark.querySelector('.pt .hollow')).not.toBeNull();
      expect(text(race(1, L).querySelector('.dl'))).toBe('—');
    });

    it('shows the completion rate, red with ✕ under 80 % and neutral otherwise', async () => {
      await render();
      const rate = (model: string, stage = 0) => race(stage, model).querySelector<HTMLElement>('.ratec')!;
      expect(text(rate(L).querySelector('.rv'))).toBe('100 %');
      expect(rate(L).classList.contains('low')).toBe(false);
      expect(rate(L).querySelector('[aria-hidden]')).toBeNull();
      // Review stage: llama 2 of 4, qwen 2 of 3.
      expect(text(rate(L, 1).querySelector('.rv'))).toBe('✕ 50 %');
      expect(text(rate(Q, 1).querySelector('.rv'))).toBe('✕ 67 %');
      expect(rate(L, 1).classList.contains('low')).toBe(true);
      expect(rate(L, 1).querySelector('[aria-hidden="true"]')!.textContent).toContain('✕');
    });

    it('treats exactly 80 % as fine: no red and no ✕', async () => {
      await render([
        run('e1', 'dev', L, 1, [['C', 1000], ['C', 800]]),
        run('e2', 'dev', L, 2, [['C', 1000], ['C', 800]]),
        run('e3', 'dev', L, 3, [['C', 1000], ['C', 800]]),
        run('e4', 'dev', L, 4, [['C', 1000], ['C', 800]]),
        run('e5', 'dev', L, 5, [['F', 1000], ['C', 800]]),
      ]);
      expect(text(race(0, L).querySelector('.ratec .rv'))).toBe('80 %');
      expect(race(0, L).querySelector('.ratec')!.classList.contains('low')).toBe(false);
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

    it('opens on keyboard focus too, right after the races of its stage so Tab reaches its link', async () => {
      await render();
      mark('l2:generate-code').focus();
      await settle();
      expect(tip()).not.toBeNull();
      expect(tip()!.previousElementSibling).toBe(stages()[0].querySelector('.race'));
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

    it('is placed above the point when there is room and below near the top edge, inside the viewport', async () => {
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

    it('Escape from inside the tooltip returns focus to the point', async () => {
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

    it('a tap (click) pins it and a click outside unpins it', async () => {
      await render();
      await click(mark('l1:generate-code'));
      expect(tip()).not.toBeNull();
      expect(mark('l1:generate-code').getAttribute('aria-pressed')).toBe('true');
      await click(heading()!);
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
    it('keeps one tab stop per stage (roving tabindex), on the first point of the first row by default', async () => {
      await render();
      for (const stage of [0, 1]) {
        expect(marks(stage).filter((m) => m.getAttribute('tabindex') === '0')).toHaveLength(1);
      }
      // The tab stop is the leftmost point of the first row (llama, 1.0 s), whatever the DOM order (by time).
      expect(marks(0).map((m) => m.getAttribute('data-k'))).toEqual([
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

    it('moves with Left/Right/Home/End among the points of a row and updates the tab stop', async () => {
      await render();
      mark('l1:generate-code').focus();
      await settle();

      press(document.activeElement!, 'ArrowRight');
      await settle();
      expect(document.activeElement).toBe(mark('l0:generate-code'));
      expect(mark('l0:generate-code').getAttribute('tabindex')).toBe('0');
      expect(mark('l1:generate-code').getAttribute('tabindex')).toBe('-1');

      press(document.activeElement!, 'End');
      await settle();
      expect(document.activeElement).toBe(mark('l3:generate-code'));

      press(document.activeElement!, 'ArrowRight');
      await settle();
      expect(document.activeElement).toBe(mark('l3:generate-code'));

      press(document.activeElement!, 'Home');
      await settle();
      expect(document.activeElement).toBe(mark('l1:generate-code'));

      press(document.activeElement!, 'ArrowLeft');
      await settle();
      expect(document.activeElement).toBe(mark('l1:generate-code'));
    });

    it('jumps between rows with Up/Down to the closest point by duration, staying in the stage', async () => {
      await render();
      mark('q2:generate-code').focus();
      await settle();

      press(document.activeElement!, 'ArrowUp');
      await settle();
      expect(document.activeElement).toBe(mark('l3:generate-code'));
      expect(text(tip())).toContain('Generar código');

      press(document.activeElement!, 'ArrowUp');
      await settle();
      expect(document.activeElement).toBe(mark('l3:generate-code'));

      press(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement).toBe(mark('q1:generate-code'));

      // The last row: Down stays; it never jumps to the next stage.
      press(document.activeElement!, 'ArrowDown');
      await settle();
      expect(document.activeElement).toBe(mark('q1:generate-code'));
    });

    it('ignores other keys', async () => {
      await render();
      mark('l1:generate-code').focus();
      const event = new KeyboardEvent('keydown', { key: 'a', bubbles: true, cancelable: true });
      mark('l1:generate-code').dispatchEvent(event);
      expect(event.defaultPrevented).toBe(false);
    });

    it('names the group of each stage with the keys that move around it', async () => {
      await render();
      const group = stages()[0].querySelector('.race')!;
      expect(group.getAttribute('role')).toBe('group');
      expect(group.getAttribute('aria-label')).toContain('una fila por modelo');
      expect(group.getAttribute('aria-label')).toContain('Flechas');
    });
  });

  describe('"Ver datos"', () => {
    it('is a real <details>, closed by default, under the stages', async () => {
      await render();
      expect(details().open).toBe(false);
      expect(text(details().querySelector('summary'))).toBe('Ver datos');
      expect(root.querySelector('.stages')!.compareDocumentPosition(details())).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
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
      // n < 3: dashes instead of statistics, n as completed/observed and the completion stays.
      expect(rows(1)).toEqual([
        [L, '2/4', '—', '—', '—', '50 %'],
        [Q, '2/3', '—', '—', '—', '67 %'],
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

    it('is not there while there is nothing to tabulate (loading, error, empty period)', async () => {
      await render('pending');
      expect(root.querySelector('details.data')).toBeNull();
      http.expectOne('/api/runs').flush(RUNS);
      await settle();
      expect(root.querySelector('details.data')).not.toBeNull();
      await choose(pipelineSelect(), 'bug');
      await choose(periodSelect(), '7d');
      expect(root.querySelector('details.data')).toBeNull();
    });
  });

  describe('states', () => {
    it('shows a loading state while the history is on its way', async () => {
      await render('pending');
      expect(text(root.querySelector('.stages'))).toContain('Cargando ejecuciones…');
      expect(root.querySelector('.stages')!.getAttribute('aria-busy')).toBe('true');
      expect(stages()).toHaveLength(0);
      expect(root.querySelector('.skel')!.getAttribute('aria-hidden')).toBe('true');
      expect(root.querySelectorAll('[aria-live]')).toHaveLength(1);
      http.expectOne('/api/runs').flush(RUNS);
      await settle();
      expect(stages()).toHaveLength(2);
    });

    it('shows an error with a retry that asks the store to refresh again', async () => {
      await render('error');
      expect(text(root.querySelector('.stages'))).toContain('No se pudieron cargar las ejecuciones');
      expect(text(root.querySelector('.stages'))).toContain('No se modificó ningún dato.');
      expect(stages()).toHaveLength(0);

      button('Reintentar')!.click();
      await settle();
      http.expectOne('/api/runs').flush(RUNS);
      await settle();

      expect(text(root.querySelector('.stages'))).not.toContain('No se pudieron');
      expect(marks()).toHaveLength(14);
    });

    it('shows "Todavía no hay ejecuciones" with a link to the workbench when there are no runs at all', async () => {
      await render([]);
      expect(text(root.querySelector('.stages'))).toContain('Todavía no hay ejecuciones');
      expect(root.querySelector<HTMLAnchorElement>('.stages a')!.getAttribute('href')).toBe('/');
      expect(stages()).toHaveLength(0);
    });

    it('treats runs without steps as having no observations', async () => {
      await render([{ ...RUNS[0], steps: undefined }]);
      expect(text(root.querySelector('.stages'))).toContain('Todavía no hay ejecuciones');
    });

    it('shows the empty period state with the date of the last run and a way to widen it', async () => {
      await render();
      await choose(pipelineSelect(), 'bug');
      await choose(periodSelect(), '7d');

      expect(stages()).toHaveLength(0);
      const plot = text(root.querySelector('.stages'));
      expect(plot).toContain('Sin ejecuciones en los últimos 7 días');
      expect(plot).toContain(`La última fue el ${formatDayYear(NOW - 10 * DAY)}`);

      button('Ver últimos 30 días')!.click();
      await wait(80);
      await settle();
      expect(periodSelect().value).toBe('30d');
      expect(marks()).toHaveLength(4);
      expect(document.activeElement).toBe(root.querySelector('main'));
    });

    it('shows a pipeline without runs as "Todavía no hay ejecuciones de este pipeline"', async () => {
      await render(RUNS.filter((r) => r.pipelineId === 'dev'));
      await choose(pipelineSelect(), 'bug');
      expect(text(root.querySelector('.stages'))).toContain('Todavía no hay ejecuciones de este pipeline');
    });

    it('handles the small-sample case: every model under n = 3 gets "Sin ganador" and hollow points', async () => {
      await render([
        run('s1', 'dev', L, 1, [['C', 1000], ['C', 800]]),
        run('s2', 'dev', L, 2, [['C', 2000], ['C', 900]]),
        run('s3', 'dev', Q, 3, [['C', 4000], ['C', 1000]]),
      ]);
      expect(answer(0)).toBe('Sin ganador: pocas ejecuciones (n<3)');
      expect(answer(1)).toBe('Sin ganador: pocas ejecuciones (n<3)');
      expect(races(0).map((r) => text(r.querySelector('.mlab')))).toEqual(['n<3', 'n<3']);
      expect(marks().every((m) => m.classList.contains('hollow'))).toBe(true);
      expect(root.querySelectorAll('.bar')).toHaveLength(0);
      expect(root.querySelectorAll('.win')).toHaveLength(0);
    });

    it('keeps the last list and says so when a later refresh fails', async () => {
      await render();
      const refresh = fixture.componentInstance.store.refreshHistory();
      http.expectOne('/api/runs').flush({ message: 'down' }, { status: 503, statusText: 'Service Unavailable' });
      await refresh;
      await settle();
      expect(marks()).toHaveLength(14);
      expect(text(root.querySelector('.stages'))).not.toContain('No se pudieron cargar');
      expect(text(root.querySelector('main'))).toContain('No se pudo actualizar');
    });
  });
});
