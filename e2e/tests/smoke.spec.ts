import { expect, test, type Page } from '@playwright/test';

/**
 * Smoke tests against the real stack (nginx + Spring Boot) with a fake Ollama.
 * Only auto-waiting assertions: no fixed sleeps.
 */

interface Diagnostics {
  consoleErrors: string[];
  pageErrors: string[];
}

/** Records console errors, uncaught page errors and CSP violations (reported through the page). */
async function collectDiagnostics(page: Page): Promise<Diagnostics> {
  const diagnostics: Diagnostics = { consoleErrors: [], pageErrors: [] };
  page.on('console', (message) => {
    if (message.type() === 'error') diagnostics.consoleErrors.push(message.text());
  });
  page.on('pageerror', (error) => diagnostics.pageErrors.push(error.message));
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP violation: ${event.violatedDirective} ${event.blockedURI}`);
    });
  });
  return diagnostics;
}

test.describe('smoke', () => {
  test('GET /api/pipelines through nginx returns the catalog', async ({ request }) => {
    const response = await request.get('/api/pipelines');
    expect(response.status()).toBe(200);
    const pipelines = (await response.json()) as { id: string }[];
    expect(pipelines.map((p) => p.id)).toContain('code-dev-pipeline');
  });

  test('workbench loads the catalog with security headers, fonts and no errors', async ({ page }) => {
    const diagnostics = await collectDiagnostics(page);

    const response = await page.goto('/');
    expect(response).not.toBeNull();
    const headers = response!.headers();
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['x-content-type-options']).toBe('nosniff');

    // Catalog comes from the backend: pipelines from the repo, models from the fake Ollama.
    await expect(page.getByRole('heading', { level: 1, name: 'Pipeline orchestrator' })).toBeAttached();
    await expect(page.getByLabel('Pipeline', { exact: true })).toContainText('Code → Tests → Review');
    await expect(page.getByLabel('Model', { exact: true })).toContainText('fake-model:1b');
    await expect(page.getByRole('button', { name: 'Run pipeline' })).toBeVisible();

    // At least one self-hosted font was actually loaded.
    await expect
      .poll(() => page.evaluate(() => [...document.fonts].filter((f) => f.status === 'loaded').length))
      .toBeGreaterThan(0);

    expect(diagnostics.consoleErrors, 'console errors / CSP violations').toEqual([]);
    expect(diagnostics.pageErrors, 'uncaught page errors').toEqual([]);
  });

  test('lazy routes render through the top bar links', async ({ page }) => {
    const diagnostics = await collectDiagnostics(page);
    await page.goto('/');
    const nav = page.getByRole('navigation', { name: 'Primary' });

    await nav.getByRole('link', { name: 'History' }).click();
    await expect(page).toHaveURL(/\/historial$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Run history' })).toBeVisible();

    await nav.getByRole('link', { name: 'Observatory' }).click();
    await expect(page).toHaveURL(/\/observatorio$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Observatory' })).toBeAttached();

    expect(diagnostics.consoleErrors, 'console errors / CSP violations').toEqual([]);
    expect(diagnostics.pageErrors, 'uncaught page errors').toEqual([]);
  });
});
