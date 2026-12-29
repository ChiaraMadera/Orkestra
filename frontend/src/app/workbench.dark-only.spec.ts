import { readFileSync } from 'node:fs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * T11 (S11): the app is dark only (no theme toggle, no `data-theme`, `color-scheme` is "dark") and the
 * Workbench shows no title: its `h1` stays for assistive technology and the skip link, hidden even
 * when it has focus. The other pages keep their visible `h1`.
 */

const PIPELINES = [
  {
    id: 'code-dev-pipeline',
    displayName: 'Pipeline de Desarrollo',
    description: 'Código -> Review',
    steps: [{ stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' }],
  },
];
const AGENTS = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };
const RUN = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Pipeline de Desarrollo',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 800,
  stepCount: 1,
  createdAt: '2026-01-10T12:00:00Z',
  steps: [
    { stepIndex: 0, stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código', status: 'COMPLETED', durationMs: 500 },
  ],
};
const DETAIL = {
  ...RUN,
  originalInput: 'Implementa un CuitValidator',
  errorMessage: null,
  steps: [{ ...RUN.steps[0], model: 'llama3.2:3b', output: 'class CuitValidator {}', errorMessage: null }],
};

// `ng test` runs from the frontend directory; the real files are read so the tests cannot drift from them.
const indexHtml = readFileSync('src/index.html', 'utf8');
const globalStyles = readFileSync('src/styles.css', 'utf8');

const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('T11: dark only and a Workbench without a visible title (S11)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;
  let router: Router;
  let styleEl: HTMLStyleElement;

  beforeEach(async () => {
    vi.stubGlobal('fetch', new SseServerStub().fetch);
    // The unit-test builder does not load the global stylesheet: add the real one so computed styles are real.
    styleEl = document.createElement('style');
    styleEl.textContent = globalStyles;
    document.head.appendChild(styleEl);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    router = TestBed.inject(Router);
  });

  afterEach(() => {
    http.verify();
    styleEl.remove();
    vi.unstubAllGlobals();
  });

  async function settle(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      await wait();
      fixture.detectChanges();
    }
  }

  async function render(url: string, detail?: object): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await router.navigateByUrl(url);
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush([RUN]);
    await settle();
    if (detail) {
      http.expectOne('/api/runs/run-1').flush(detail);
      await settle();
    }
  }

  const h1 = () => root.querySelector<HTMLElement>('main h1')!;
  const isClipped = (el: HTMLElement) => {
    const style = getComputedStyle(el);
    return style.width === '1px' && style.height === '1px' && style.position === 'absolute';
  };

  describe('(a) top bar', () => {
    it('has no theme button: only the three navigation links', async () => {
      await render('/');

      const bar = root.querySelector('header')!;
      expect(bar.querySelectorAll('button')).toHaveLength(0);
      expect(Array.from(bar.querySelectorAll('a')).map((a) => a.textContent?.trim())).toEqual([
        'Workbench',
        'Historial',
        'Observatorio',
      ]);
      expect(bar.textContent).not.toMatch(/claro|oscuro|tema/i);
    });
  });

  describe('(b) dark only', () => {
    it('leaves no data-theme on the document and declares color-scheme "dark" in index.html', async () => {
      await render('/');

      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      const page = new DOMParser().parseFromString(indexHtml, 'text/html');
      expect(page.querySelector('meta[name="color-scheme"]')!.getAttribute('content')).toBe('dark');
      const themeColors = Array.from(page.querySelectorAll('meta[name="theme-color"]'));
      expect(themeColors.map((m) => m.getAttribute('content'))).toEqual(['#0D0D11']);
      expect(page.querySelector('script')).toBeNull();
    });

    it('stylesheet is dark only: color-scheme dark, no light-dark(), no prefers-color-scheme, no light tokens', () => {
      expect(globalStyles).toMatch(/color-scheme:\s*dark;/);
      expect(globalStyles).not.toMatch(/light-dark\(|prefers-color-scheme|data-theme|-light\b|color-scheme\b[^;]*light/);
    });
  });

  describe('(c) Workbench heading', () => {
    it('is an h1 with sr-only, the skip link target, and stays clipped when focused', async () => {
      await render('/');

      expect(h1().id).toBe('workbench-heading');
      expect(h1().classList.contains('sr-only')).toBe(true);
      expect(h1().classList.contains('visually-hidden')).toBe(false);
      expect(root.querySelector<HTMLAnchorElement>('a.skip-link')!.getAttribute('href')).toBe('#workbench-heading');
      expect(isClipped(h1())).toBe(true);

      h1().focus();
      expect(document.activeElement).toBe(h1());
      expect(isClipped(h1())).toBe(true);
    });

    it('stays clipped after navigating back from /historial (the app moves focus to it)', async () => {
      await render('/historial');
      await router.navigateByUrl('/');
      await settle();
      await wait(50);
      await settle();

      expect(document.activeElement).toBe(h1());
      expect(isClipped(h1())).toBe(true);
    });

    it('.visually-hidden keeps revealing on focus (skip link) while .sr-only does not', async () => {
      await render('/');

      const skip = root.querySelector<HTMLAnchorElement>('a.skip-link')!;
      expect(isClipped(skip)).toBe(true);
      skip.focus();
      expect(isClipped(skip)).toBe(false);
    });
  });

  describe('(d) other pages keep a visible h1', () => {
    it('/historial', async () => {
      await render('/historial');

      expect(h1().textContent).toMatch(/^\s*Historial/);
      expect(h1().classList.contains('sr-only')).toBe(false);
      expect(h1().classList.contains('visually-hidden')).toBe(false);
      expect(isClipped(h1())).toBe(false);
    });

    it('/historial/:id', async () => {
      await render('/historial/run-1', DETAIL);

      expect(h1().id).toBe('run-detail-heading');
      expect(h1().classList.contains('sr-only')).toBe(false);
      expect(h1().classList.contains('visually-hidden')).toBe(false);
      expect(isClipped(h1())).toBe(false);
    });
  });
});
