import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { App } from './app';

describe('App', () => {
  let httpMock: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    httpMock = TestBed.inject(HttpTestingController);
  });

  it('crea el workbench con modo oscuro por defecto y carga catálogo e historial', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();

    httpMock.expectOne('/api/pipelines').flush([
      {
        id: 'code-dev-pipeline',
        displayName: 'Pipeline de Desarrollo',
        description: 'Código -> Tests -> Review',
        steps: [
          { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' },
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
    expect(compiled.querySelector('h1')?.textContent).toContain('Pipeline Multi-Agente');
    expect(compiled.querySelector('a.skip-link')).toBeTruthy();
    expect(compiled.querySelectorAll('.step-card').length).toBe(1);
    httpMock.verify();
  });
});
