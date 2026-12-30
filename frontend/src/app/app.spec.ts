import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './app';
import { routes } from './app.routes';
import { byRole } from './testing/dom-helpers';

describe('App', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('creates Orkestra in dark mode with the stage column and quick presets', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');

    httpMock.expectOne('/api/pipelines').flush([
      {
        id: 'code-dev-pipeline',
        displayName: 'Code → Tests → Review',
        description: 'Code -> Tests -> Review',
        steps: [
          { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generate code' },
          { stepId: 'generate-tests', agentId: 'test-generator', displayName: 'Generate JUnit tests' },
          { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
        ],
      },
    ]);
    httpMock.expectOne('/api/agents').flush([
      { id: 'code-generator', displayName: 'Code generator', inputLabel: 'Specification:' },
    ]);
    httpMock.expectOne('/api/models').flush({
      defaultModel: 'llama3.2:3b',
      models: ['llama3.2:3b'],
    });

    await new Promise((resolve) => setTimeout(resolve, 0));
    httpMock.expectOne('/api/runs').flush([]);
    await new Promise((resolve) => setTimeout(resolve, 0));
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Pipeline orchestrator');
    expect(byRole(compiled, 'link', /^Skip to /)[0]).toBeTruthy();
    expect(compiled.querySelectorAll('main li.stage').length).toBe(3);
    // S10: idle, no stage has output to show, and a stage that has not started is not a disclosure.
    expect(compiled.querySelectorAll('.out').length).toBe(0);
    expect(compiled.querySelectorAll('main li.stage h3 button').length).toBe(0);

    // Applying a quick example loads the prompt automatically
    fixture.componentInstance.applyPreset(fixture.componentInstance.presets[0]);
    expect(fixture.componentInstance.promptInput()).toContain('Money');
    httpMock.verify();
  });
});
