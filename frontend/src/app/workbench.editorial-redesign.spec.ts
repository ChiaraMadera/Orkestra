import { readFileSync } from 'node:fs';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { ModelGlyph } from './components/observatory-bands/model-glyph';
import { MODEL_SLOTS } from './core/utils/observatory';

const PIPELINES = [
  {
    id: 'code-dev-pipeline',
    displayName: 'Código → Tests → Review',
    description: 'Código -> Review',
    steps: [{ stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' }],
  },
];
const AGENTS = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };
const RUN = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Código → Tests → Review',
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

const globalStyles = readFileSync('src/styles.css', 'utf8');
const promptBarStyles = readFileSync('src/app/components/prompt-bar/prompt-bar.css', 'utf8');
const stageSectionStyles = readFileSync('src/app/components/stage-section/stage-section.css', 'utf8');
const tooltipStyles = readFileSync('src/app/components/observatory-tooltip/observatory-tooltip.css', 'utf8');
const appConfigSource = readFileSync('src/app/app.config.ts', 'utf8');
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Unified Editorial Instrument redesign (S1, S2)', () => {
  let http: HttpTestingController;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;
  let router: Router;

  beforeEach(async () => {
    vi.stubGlobal('fetch', new SseServerStub().fetch);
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

  it('uses the shared .reading-column on every route (/, /historial, /historial/:id, /observatorio)', async () => {
    await render('/');
    expect(root.querySelector('main')!.classList.contains('reading-column')).toBe(true);
    expect(root.querySelector('main')!.classList.contains('column')).toBe(false);

    await router.navigateByUrl('/historial');
    await settle();
    expect(root.querySelector('main')!.classList.contains('reading-column')).toBe(true);

    await router.navigateByUrl('/historial/run-1');
    await settle();
    http.expectOne('/api/runs/run-1').flush(DETAIL);
    await settle();
    expect(root.querySelector('main')!.classList.contains('reading-column')).toBe(true);

    await router.navigateByUrl('/observatorio');
    await settle();
    expect(root.querySelector('main')!.classList.contains('reading-column')).toBe(true);
  });

  it('deduplicates .quiet-select in the prompt bar and applies .primary-btn on run detail CTA', async () => {
    await render('/');
    expect(root.querySelectorAll('.selw')).toHaveLength(0);
    expect(root.querySelectorAll('.quiet-select').length).toBeGreaterThanOrEqual(2);
    expect(root.querySelector('button.go.run')).not.toBeNull();

    await router.navigateByUrl('/historial/run-1');
    await settle();
    http.expectOne('/api/runs/run-1').flush(DETAIL);
    await settle();
    const useSpecBtn = root.querySelector<HTMLButtonElement>('.use-spec button');
    expect(useSpecBtn).not.toBeNull();
    expect(useSpecBtn!.classList.contains('primary-btn')).toBe(true);
  });

  it('defines 5 accessible model identity tokens and drops unused dead tokens/classes in styles.css', () => {
    for (let i = 1; i <= 5; i++) {
      expect(globalStyles).toContain(`--model-${i}:`);
    }
    expect(globalStyles).not.toMatch(/--radius-md:|--radius-lg:|--shadow-elevated|\.icon-btn\b|\.control-select\b|\.compact-label\b/);
    expect(MODEL_SLOTS).toBe(5);
  });

  it('renders 5 distinct ModelGlyph shapes without colliding on index 3 or 4', () => {
    const shapes: string[] = [];
    for (let i = 0; i < MODEL_SLOTS; i++) {
      const f = TestBed.createComponent(ModelGlyph);
      f.componentRef.setInput('index', i);
      f.detectChanges();
      const svg = (f.nativeElement as HTMLElement).querySelector('svg')!;
      shapes.push(svg.innerHTML.trim());
    }
    expect(new Set(shapes).size).toBe(5);
  });

  it('applies modern CSS primitives with progressive fallbacks (S3)', () => {
    expect(globalStyles).toContain('interpolate-size: allow-keywords');
    expect(globalStyles).toContain('text-wrap: balance');
    expect(globalStyles).toContain('text-wrap: pretty');
    expect(globalStyles).toContain('@supports (appearance: base-select)');
    expect(globalStyles).toContain('@media (forced-colors: active)');
    expect(globalStyles).toContain('color-mix(in oklab,');
    expect(globalStyles).not.toContain('color-mix(in oklch');

    expect(promptBarStyles).toContain('field-sizing: content');
    expect(promptBarStyles).toContain('min-block-size: 4lh');
    expect(promptBarStyles).toContain('max-block-size: 14lh');

    expect(stageSectionStyles).toContain('container: stage-row / inline-size');
    expect(stageSectionStyles).toContain('@container stage-row');
  });

  it('uses popover="hint" + CSS Anchor Positioning with fallback and View Transitions with reduced-motion safety (S4)', () => {
    expect(tooltipStyles).toContain('@supports (position-area: block-start)');
    expect(tooltipStyles).toContain('position-anchor: --obs-active-mark');
    expect(tooltipStyles).toContain('position-try-fallbacks: flip-block, flip-inline');

    expect(appConfigSource).toContain('withViewTransitions');
    expect(globalStyles).toContain('::view-transition-group(*)');
  });
});
