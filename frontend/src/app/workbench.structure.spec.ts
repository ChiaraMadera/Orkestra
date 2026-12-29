import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NgForm } from '@angular/forms';
import { By } from '@angular/platform-browser';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SseServerStub } from '../testing/sse-server-stub';
import { App } from './app';
import { routes } from './app.routes';

/**
 * Structural regression guard for the component split (S3): DOM id references and the single
 * live region stay intact across component boundaries, and the composer's controls keep
 * registering on the host `<form>`'s NgForm so validation and the keyboard shortcut behave as before.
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
const MODELS = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b', 'qwen2.5:7b'] };
const OLD_RUN = {
  id: 'run-1',
  pipelineId: 'code-dev-pipeline',
  pipelineName: 'Corrida anterior',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 800,
  stepCount: 2,
  createdAt: '2026-01-10T12:00:00Z',
};
const PROMPT = 'Crea un record Money inmutable';

const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

describe('Workbench structure', () => {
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

  async function render(): Promise<void> {
    fixture = TestBed.createComponent(App);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');
    http.expectOne('/api/pipelines').flush(PIPELINES);
    http.expectOne('/api/agents').flush(AGENTS);
    http.expectOne('/api/models').flush(MODELS);
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
  }

  function button(name: string): HTMLButtonElement | null {
    const text = (el: Element) => (el.textContent ?? '').replace(/\s+/g, ' ').trim();
    const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
    return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
  }

  /** Duplicate ids and id references (for, aria-labelledby, aria-describedby, href="#…") that do not resolve. */
  function idProblems(): string[] {
    const problems: string[] = [];
    const ids = Array.from(root.querySelectorAll('[id]')).map((el) => el.id);
    const known = new Set(ids);
    ids
      .filter((id, i) => ids.indexOf(id) !== i)
      .forEach((id) => problems.push(`duplicate id "${id}"`));
    const refs: [string, string, (value: string) => string[]][] = [
      ['label[for]', 'for', (v) => [v]],
      ['[aria-labelledby]', 'aria-labelledby', (v) => v.split(/\s+/)],
      ['[aria-describedby]', 'aria-describedby', (v) => v.split(/\s+/)],
      ['[aria-controls]', 'aria-controls', (v) => v.split(/\s+/)],
      ['a[href^="#"]', 'href', (v) => [v.slice(1)]],
    ];
    for (const [selector, attr, split] of refs) {
      for (const el of Array.from(root.querySelectorAll(selector))) {
        for (const id of split(el.getAttribute(attr) ?? '').filter(Boolean)) {
          if (!known.has(id)) {
            problems.push(`${attr}="${id}" on <${el.tagName.toLowerCase()}> does not resolve`);
          }
        }
      }
    }
    return problems;
  }

  function expectStructureIntact(state: string): void {
    expect(idProblems(), state).toEqual([]);
    expect(root.querySelectorAll('[aria-live]').length, state).toBe(1);
  }

  const promptArea = () => root.querySelector<HTMLTextAreaElement>('#prompt-input')!;

  async function typePrompt(value: string): Promise<void> {
    promptArea().value = value;
    promptArea().dispatchEvent(new Event('input'));
    await settle();
  }

  async function pressEnter(modifier: 'ctrlKey' | 'metaKey'): Promise<KeyboardEvent> {
    const event = new KeyboardEvent('keydown', {
      key: 'Enter',
      [modifier]: true,
      bubbles: true,
      cancelable: true,
    });
    promptArea().dispatchEvent(event);
    await settle();
    return event;
  }

  it('keeps ids unique, every id reference resolvable and exactly one live region across states', async () => {
    await render();
    expectStructureIntact('idle');

    await typePrompt(PROMPT);
    button('Ejecutar pipeline')!.click();
    await settle();
    expectStructureIntact('running');

    server.send('step_started', { stepIndex: 0, displayName: 'Generar código', model: 'llama3.2:3b' });
    server.send('step_chunk', { stepIndex: 0, chunk: 'record Money() {}' });
    await settle();
    expect(root.querySelectorAll('figcaption[id]').length).toBe(1);
    expectStructureIntact('streaming output');

    server.send('step_completed', {
      stepIndex: 0,
      result: {
        stepId: 'generate-code',
        agentId: 'code-generator',
        displayName: 'Generar código',
        model: 'llama3.2:3b',
        output: 'record Money() {}',
        durationMs: 1200,
        status: 'COMPLETED',
        errorMessage: null,
      },
    });
    server.send('step_started', { stepIndex: 1, displayName: 'Code review', model: 'llama3.2:3b' });
    server.send('step_chunk', { stepIndex: 1, chunk: 'LGTM' });
    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();

    // S10: both outputs are in the page; the stage disclosures point at them (aria-controls resolves).
    expect(root.querySelectorAll('figcaption[id]').length).toBe(2);
    expect(root.querySelectorAll('main li.stage h3 button[aria-controls]').length).toBe(2);
    root.querySelector<HTMLButtonElement>('main li.stage h3 button')!.click();
    await settle();
    expectStructureIntact('all stage outputs');

    button('Agente')!.click();
    await settle();
    expectStructureIntact('agent mode');

    // S1/S3: the history page keeps the same guarantees (the skip link targets its heading).
    await goTo('/historial');
    expectStructureIntact('history page');
  });

  it('registers the composer controls on the host form and only starts a run for a non-blank prompt', async () => {
    await render();

    const formEl = root.querySelector('form')!;
    const form = fixture.debugElement.query(By.css('form')).injector.get(NgForm);
    expect(Object.keys(form.controls).sort()).toEqual(['prompt', 'target']);
    expect(form.invalid).toBe(true);
    expect(formEl.classList.contains('ng-invalid')).toBe(true);

    for (const blank of ['', '   ']) {
      await typePrompt(blank);
      formEl.dispatchEvent(new Event('submit', { cancelable: true }));
      await settle();
      await pressEnter('ctrlKey');
      await pressEnter('metaKey');
    }
    expect(server.calls).toHaveLength(0);
    expect(button('Cancelar')).toBeNull();

    await typePrompt(PROMPT);
    expect(form.valid).toBe(true);
    expect(form.dirty).toBe(true);
    const shortcut = await pressEnter('metaKey');
    expect(shortcut.defaultPrevented).toBe(true);
    expect(server.calls).toHaveLength(1);
    expect(JSON.parse(String(server.lastCall.init.body))).toEqual({ input: PROMPT, model: 'llama3.2:3b' });
    expect(button('Cancelar')).not.toBeNull();

    // A repeated shortcut while the run is streaming does not start a second run.
    await pressEnter('metaKey');
    expect(server.calls).toHaveLength(1);

    server.close();
    await settle();
    http.expectOne('/api/runs').flush([OLD_RUN]);
    await settle();
  });
});
