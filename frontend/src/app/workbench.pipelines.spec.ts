import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';
import { outputKind } from './core/utils/output-kind';
import { DEFAULT_PLACEHOLDER, presetsFor } from './core/utils/presets';

/**
 * Pipeline-aware composer (S3) and readable text output (S4): the prompt placeholder and the
 * "Ejemplos" list follow the selected pipeline or agent, and stages whose agent writes prose
 * (diagnosis, stories, Gherkin) render as wrapped text while code stages keep the code block.
 */

const PIPELINES = [
  {
    id: 'code-dev-pipeline',
    displayName: 'Code → Tests → Review',
    description: 'Generates code, tests, and review.',
    steps: [
      { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generate code' },
      { stepId: 'generate-tests', agentId: 'test-generator', displayName: 'Generate JUnit tests' },
      { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
    ],
  },
  {
    id: 'bugfix-pipeline',
    displayName: 'Diagnose → Fix → Regression test',
    description: 'Diagnoses, fixes, and guards a bug.',
    steps: [
      { stepId: 'diagnose-bug', agentId: 'bug-diagnoser', displayName: 'Diagnosis' },
      { stepId: 'fix-bug', agentId: 'bug-fixer', displayName: 'Fix' },
      { stepId: 'regression-test', agentId: 'test-generator', displayName: 'Regression test' },
    ],
  },
  {
    id: 'user-stories-pipeline',
    displayName: 'Stories → Criteria → Gherkin',
    description: 'User stories and Gherkin scenarios.',
    steps: [
      { stepId: 'write-stories', agentId: 'story-writer', displayName: 'Stories & criteria' },
      { stepId: 'write-gherkin', agentId: 'gherkin-writer', displayName: 'Gherkin scenarios' },
    ],
  },
];
const AGENTS = [
  { id: 'code-generator', displayName: 'Code generator', inputLabel: 'Specification' },
  { id: 'bug-diagnoser', displayName: 'Bug diagnoser', inputLabel: 'Code and error' },
  { id: 'story-writer', displayName: 'Story writer', inputLabel: 'Requirement' },
  { id: 'code-reviewer', displayName: 'Code reviewer', inputLabel: 'Code' },
];
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };

const CODE_EXAMPLES = ['Immutable Money class', 'CUIT validator', 'In-memory RateLimiter'];
const CODE_PLACEHOLDER = 'Describe the class, function, or requirement to generate...';

const BUGFIX_RUN = {
  id: 'run-bug',
  pipelineId: 'bugfix-pipeline',
  pipelineName: 'Diagnose → Fix → Regression test',
  model: 'llama3.2:3b',
  status: 'COMPLETED',
  totalDurationMs: 3000,
  stepCount: 3,
  createdAt: '2026-01-10T12:00:00Z',
};
const PROSE =
  'The root cause is that the customer map does not contain the requested key and the method returns null without checking, '.repeat(
    4,
  );
const BUGFIX_DETAIL = {
  ...BUGFIX_RUN,
  originalInput: 'NullPointerException in OrderService',
  errorMessage: null,
  steps: [
    { stepIndex: 0, stepId: 'diagnose-bug', agentId: 'bug-diagnoser', displayName: 'Diagnosis', model: 'llama3.2:3b', output: `## Diagnosis\n${PROSE}`, durationMs: 1000, status: 'COMPLETED', errorMessage: null },
    { stepIndex: 1, stepId: 'fix-bug', agentId: 'bug-fixer', displayName: 'Fix', model: 'llama3.2:3b', output: 'public class OrderService {}', durationMs: 1000, status: 'COMPLETED', errorMessage: null },
    { stepIndex: 2, stepId: 'regression-test', agentId: 'test-generator', displayName: 'Regression test', model: 'llama3.2:3b', output: 'class OrderServiceTest {}', durationMs: 1000, status: 'COMPLETED', errorMessage: null },
  ],
};

const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Pipeline-aware composer and output (S3, S4)', () => {
  let http: HttpTestingController;
  let server: SseServerStub;
  let fixture: ComponentFixture<App>;
  let root: HTMLElement;

  beforeEach(async () => {
    server = new SseServerStub();
    vi.stubGlobal('fetch', server.fetch);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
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

  async function render(runs: unknown[] = []): Promise<void> {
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

  function labelledByText(el: Element | null): string {
    const ids = (el?.getAttribute('aria-labelledby') ?? '').split(/\s+/).filter(Boolean);
    return ids.map((id) => text(root.querySelector(`#${id}`))).join(' ');
  }

  const prompt = () => root.querySelector<HTMLTextAreaElement>('#prompt-input')!;
  const examplesList = () =>
    Array.from(root.querySelectorAll('ul')).find((ul) => labelledByText(ul) === 'Examples') ?? null;
  const exampleButtons = () =>
    Array.from(examplesList()?.querySelectorAll<HTMLButtonElement>('li > button') ?? []);
  const exampleLabels = () => exampleButtons().map(text);

  async function selectTarget(id: string): Promise<void> {
    const select = root.querySelector<HTMLSelectElement>('#target-select')!;
    select.value = id;
    select.dispatchEvent(new Event('change'));
    await settle();
  }

  describe('S3: placeholder and examples per target', () => {
    it('keeps the code pipeline placeholder and its three examples', async () => {
      await render();

      expect(prompt().placeholder).toBe(CODE_PLACEHOLDER);
      expect(exampleLabels()).toEqual(CODE_EXAMPLES);
    });

    it('switching to Bug fix shows only its examples and a stack-trace placeholder', async () => {
      await render();
      await selectTarget('bugfix-pipeline');

      const labels = exampleLabels();
      expect(labels.length).toBeGreaterThanOrEqual(2);
      expect(labels.some((l) => CODE_EXAMPLES.includes(l))).toBe(false);
      expect(prompt().placeholder).not.toBe(CODE_PLACEHOLDER);
      expect(prompt().placeholder).toMatch(/stack trace/i);
    });

    it('applying a Bug fix example fills the prompt with Java code and a stack trace, without running', async () => {
      await render();
      await selectTarget('bugfix-pipeline');

      exampleButtons()[0].click();
      await settle();
      const value = prompt().value;
      expect(value).toMatch(/class \w+/);
      expect(value).toMatch(/java\.lang\.\w+Exception/);
      expect(value).toMatch(/\n\s+at [\w.$]+\([\w]+\.java:\d+\)/);
      expect(server.calls).toHaveLength(0);
    });

    it('every Bug fix example carries code plus an exception stack trace', () => {
      const { presets } = presetsFor('bugfix-pipeline');
      expect(presets.length).toBeGreaterThanOrEqual(2);
      for (const preset of presets) {
        expect(preset.prompt).toMatch(/class \w+/);
        expect(preset.prompt).toMatch(/Exception/);
        expect(preset.prompt).toMatch(/\bat [\w.$]+\(\w+\.java:\d+\)/);
      }
    });

    it('switching to User stories shows only requirement examples and fills the prompt', async () => {
      await render();
      await selectTarget('user-stories-pipeline');

      const labels = exampleLabels();
      expect(labels.length).toBeGreaterThanOrEqual(2);
      expect(labels.some((l) => CODE_EXAMPLES.includes(l))).toBe(false);
      expect(prompt().placeholder).toMatch(/requirement/i);
      expect(prompt().placeholder).not.toBe(CODE_PLACEHOLDER);

      exampleButtons()[1].click();
      await settle();
      expect(prompt().value).toBe(presetsFor('user-stories-pipeline').presets[1].prompt);
    });

    it('switching back to the code pipeline restores its placeholder and examples', async () => {
      await render();
      await selectTarget('user-stories-pipeline');
      await selectTarget('code-dev-pipeline');

      expect(prompt().placeholder).toBe(CODE_PLACEHOLDER);
      expect(exampleLabels()).toEqual(CODE_EXAMPLES);
    });

    it('in agent mode follows the selected agent, and hides the list for an agent without examples', async () => {
      await render();
      button('Agent')!.click();
      await settle();

      expect(exampleLabels()).toEqual(CODE_EXAMPLES);
      await selectTarget('bug-diagnoser');
      expect(exampleLabels()).toEqual(presetsFor('bugfix-pipeline').presets.map((p) => p.label));
      expect(prompt().placeholder).toBe(presetsFor('bugfix-pipeline').placeholder);

      await selectTarget('code-reviewer');
      expect(examplesList()).toBeNull();
      expect(prompt().placeholder).not.toBe('');
    });

    it('falls back to a generic placeholder and no examples for an unknown target', () => {
      expect(presetsFor('some-future-pipeline')).toEqual({ placeholder: DEFAULT_PLACEHOLDER, presets: [] });
      expect(presetsFor('agent:unknown')).toEqual({ placeholder: DEFAULT_PLACEHOLDER, presets: [] });
    });
  });

  describe('S4: text vs code output', () => {
    it('classifies stages by agent: diagnosis, stories and Gherkin are text; code, tests, fix and unknown are code', () => {
      expect(['bug-diagnoser', 'story-writer', 'gherkin-writer'].map(outputKind)).toEqual(['text', 'text', 'text']);
      expect(['code-generator', 'test-generator', 'bug-fixer', 'code-reviewer', 'mystery'].map(outputKind)).toEqual([
        'code',
        'code',
        'code',
        'code',
        'code',
      ]);
    });

    it('renders prose stages as wrapped text and code stages as a code block, both copyable and accessible', async () => {
      await render([BUGFIX_RUN]);
      // Saved runs are opened from the history page (S1) on their own page (S2).
      await goTo('/historial');
      root.querySelector<HTMLAnchorElement>('[aria-label="Run history"] tbody th[scope="row"] a')!.click();
      await settle();
      http.expectOne('/api/runs/run-bug').flush(BUGFIX_DETAIL);
      await settle();
      button('View all 3 stages')!.click();
      await settle();

      const panels = Array.from(root.querySelectorAll<HTMLElement>('.output-panel'));
      expect(panels).toHaveLength(3);
      const [diagnosis, fix, test] = panels;

      const prose = diagnosis.querySelector<HTMLElement>('.text-output')!;
      expect(prose).toBeTruthy();
      expect(prose.tagName).not.toBe('PRE');
      expect(diagnosis.querySelector('pre.code-output')).toBeNull();
      expect(prose.textContent).toContain('## Diagnosis');
      expect(prose.getAttribute('role')).toBe('region');
      expect(prose.getAttribute('tabindex')).toBe('0');
      expect(text(root.querySelector(`#${prose.getAttribute('aria-labelledby')}`))).toBe(
        'Output generated by Diagnosis',
      );
      expect(diagnosis.querySelector('[aria-label="Copy output from Diagnosis"]')).toBeTruthy();

      for (const [panel, name] of [
        [fix, 'Fix'],
        [test, 'Regression test'],
      ] as const) {
        const code = panel.querySelector<HTMLElement>('pre.code-output')!;
        expect(code).toBeTruthy();
        expect(code.querySelector('code')).toBeTruthy();
        expect(panel.querySelector('.text-output')).toBeNull();
        expect(code.getAttribute('role')).toBe('region');
        expect(code.getAttribute('tabindex')).toBe('0');
        expect(panel.querySelector(`[aria-label="Copy output from ${name}"]`)).toBeTruthy();
      }
    });
  });
});
