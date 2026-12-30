import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { ModelsResponse } from '../core/models/api.models';
import { AGENTS, MODELS, PIPELINES } from './fixtures';

/** Whitespace-normalised text content of an element (empty string when absent). */
export const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

export const wait = (ms = 0) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Lets pending promises and timers run, re-rendering after each tick. */
export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  for (let i = 0; i < 3; i++) {
    await wait();
    fixture.detectChanges();
  }
}

/** Navigates within the app and waits for the new page to render. */
export async function goTo(fixture: ComponentFixture<unknown>, url: string): Promise<void> {
  await TestBed.inject(Router).navigateByUrl(url);
  await settle(fixture);
}

/** The button whose accessible name (aria-label, else text) is exactly `name`. */
export function findButton(root: HTMLElement, name: string): HTMLButtonElement | null {
  const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>('button'));
  return buttons.find((b) => (b.getAttribute('aria-label') ?? text(b)) === name) ?? null;
}

/** Answers the three catalog requests the app fires on start-up (pipelines, agents, models). */
export function flushCatalog(http: HttpTestingController, models: ModelsResponse = MODELS): void {
  http.expectOne('/api/pipelines').flush(PIPELINES);
  http.expectOne('/api/agents').flush(AGENTS);
  http.expectOne('/api/models').flush(models);
}
