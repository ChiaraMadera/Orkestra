import { provideHttpClient } from '@angular/common/http';
import { provideRouter, Router } from '@angular/router';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './app';
import { routes } from './app.routes';

describe('App', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter(routes)],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('crea Orkestra en modo oscuro con rail de pipeline y presets rápidos', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await TestBed.inject(Router).navigateByUrl('/');

    httpMock.expectOne('/api/pipelines').flush([
      {
        id: 'code-dev-pipeline',
        displayName: 'Pipeline de Desarrollo',
        description: 'Código -> Tests -> Review',
        steps: [
          { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' },
          { stepId: 'generate-tests', agentId: 'test-generator', displayName: 'Generar tests JUnit' },
          { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
        ],
      },
    ]);
    httpMock.expectOne('/api/agents').flush([
      { id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación:' },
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
    expect(fixture.componentInstance.theme.scheme()).toBe('dark');
    expect(compiled.querySelector('h1')?.textContent).toContain('Orquestador de pipelines');
    expect(compiled.querySelector('a.skip-link')).toBeTruthy();
    expect(compiled.querySelectorAll('.wf-row').length).toBe(3);
    // S6: idle, the output panel is hidden; selecting a stage shows its output.
    expect(compiled.querySelectorAll('.output-panel').length).toBe(0);
    compiled.querySelector<HTMLButtonElement>('.wf-row')!.click();
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.output-panel').length).toBe(1);

    // Aplicar un ejemplo rápido carga el prompt automáticamente
    fixture.componentInstance.applyPreset(fixture.componentInstance.presets[0]);
    expect(fixture.componentInstance.promptInput()).toContain('Money');
    httpMock.verify();
  });
});
