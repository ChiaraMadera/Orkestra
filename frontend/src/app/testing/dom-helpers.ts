import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import type { AgentDto, ModelsResponse, PipelineDto } from '../core/models/api.models';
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

/**
 * Answers the three catalog requests the app fires on start-up (pipelines, agents, models).
 * Specs with their own catalog pass it explicitly.
 */
export function flushCatalog(
  http: HttpTestingController,
  models: ModelsResponse = MODELS,
  pipelines: PipelineDto[] = PIPELINES,
  agents: AgentDto[] = AGENTS,
): void {
  http.expectOne('/api/pipelines').flush(pipelines);
  http.expectOne('/api/agents').flush(agents);
  http.expectOne('/api/models').flush(models);
}

/** Elements matching `selector` under `root`, as a typed array. */
export function all<T extends Element = HTMLElement>(root: ParentNode, selector: string): T[] {
  return Array.from(root.querySelectorAll<T>(selector));
}

/** Selectors for the ARIA roles `byRole` understands (explicit `role` attribute or implicit tag role). */
const IMPLICIT_ROLES: Record<string, string> = {
  alert: '[role="alert"]',
  table: 'table, [role="table"]',
  link: 'a[href], [role="link"]',
  heading: 'h1, h2, h3, h4, h5, h6, [role="heading"]',
  region: '[role="region"]',
  list: 'ul, ol, [role="list"]',
};

/**
 * Elements with the given ARIA role, optionally narrowed by accessible name (`aria-label`, else
 * visible text; a RegExp matches a part of it). Only the roles in IMPLICIT_ROLES are known.
 */
export function byRole<T extends HTMLElement = HTMLElement>(root: ParentNode, role: string, name?: string | RegExp): T[] {
  const selector = IMPLICIT_ROLES[role];
  if (!selector) {
    throw new Error(`Unknown role "${role}"`);
  }
  return all<T>(root, selector).filter((el) => {
    const label = el.getAttribute('aria-label') ?? text(el);
    return name === undefined || (typeof name === 'string' ? label === name : name.test(label));
  });
}
