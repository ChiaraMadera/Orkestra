# Angular Frontend Workbench (Dark-Mode First, SSE Streaming, A11y & SEO)

Objective: Scaffold and implement a modern Angular standalone + signals frontend in `frontend/` consuming the Spring Boot REST + SSE API (`/api/agents`, `/api/pipelines`, `/api/models`, `/api/runs`, `/api/pipelines/{id}/stream`, `/api/agents/{id}/stream`), dark-mode by default, following Modern Web Guidance for dark mode, accessibility (WCAG AA), semantic HTML, and SEO metadata.
Branch: `feat/angular-frontend` | Delivery strategy: `ask-on-risk` | Test/Build runner: `pnpm --dir frontend build` & unit tests | Forecast: ~900 authored changed lines across 2 work-unit commits.

## Specs

- **S1 (Angular Standalone + Signals Scaffold):** Create `frontend/` with Angular CLI (standalone components, strict TypeScript, SCSS/CSS, no NgModule, dev proxy to `http://localhost:8080/api`).
- **S2 (Dark Mode Default & Modern Web Guidance):** Default to dark mode (`#0D1117` base, `#161B22` surfaces, `#F0F6FC` text, `#58A6FF` technical accent) with FOUC-free `<meta name="color-scheme" content="dark light">`, inline pre-paint script, `light-dark()` tokens with fallbacks, `scrollbar-color`, `accent-color`, and an accessible theme toggle.
- **S3 (Semantic HTML, Accessibility WCAG AA & SEO):** `<html lang="es">`, SEO metadata (`<title>`, `<meta name="description">`, Open Graph, `theme-color`, SVG favicon, dynamic document title), semantic landmarks (`<header>`, `<aside>`, `<main>`), single `<h1>` with skip-link (`tabindex="-1"`), sequential headings, explicit `<label for>`, `aria-describedby`, `:focus-visible` outlines, >= 24x24px targets, `<progress>` for active runs, single `aria-live="polite"` announcer (never spamming per token), `role="alert"` for errors, accessible `<figure>`/`<pre>` code regions with disambiguated copy buttons, and `prefers-reduced-motion` support.
- **S4 (Typed Services & SSE Streaming with Real Cancellation):** Implement `CatalogService`, `RunHistoryService`, and `PipelineStreamService` using `fetch` + `ReadableStream` + `AbortController` to parse named SSE events (`step_started`, `step_chunk`, `step_completed`, `step_failed`, `pipeline_completed`, `pipeline_cancelled`, `pipeline_failed`, `run_saved`) and cancel in-flight backend streams on user click.
- **S5 (Workbench UI + History & Verification):** Build the 2-column workbench (Pipeline / Single Agent mode toggle, dynamic Ollama model selector, prompt input with `Ctrl+Enter` + explicit submit/cancel, live step-by-step output with per-step latency & copy button, persisted H2 run history sidebar with detail view) and verify with production build + automated tests.

## Tasks

- [x] **T1** (`S1`, `S2`, `S3`) — route: `inline` — Scaffold Angular workspace in `frontend/`, configure proxy to `:8080`, SEO/meta/dark-mode-default FOUC-free `index.html`, design tokens & accessible global CSS (`styles.css`). Status: `done` | Risk: `none`
- [x] **T2** (`S3`, `S4`, `S5`) — route: `inline` — Implement typed API models, REST & SSE streaming services (with unit tests for SSE parser & cancellation), and the accessible dark-mode Workbench + History UI, verified with tests and production build. Status: `done` | Risk: `none`

## Log

- **L1 (2026-12-26):** User authorized Step 2 with dark mode default, Modern Web Guidance, SEO, and Accessibility verbatim:
  > "si pero antes, como vas a diseñar la interfaz?"
  > "modo oscuro por defecto, vas a tener que usar /modern-web-guidance para el diseño junto con el SEO , Accesibilidad etc"
- **L2 (2026-12-26):** Retrieved Modern Web Guidance guides (`dark-mode`, `dark-mode-toggle`, `accessibility`, `html`, `ime-safe-enter-submit`). Created branch `feat/angular-frontend` from `main` (`4b01ea3`). Verified Node `v26.14.0`, npm `11.21.3`, pnpm `12.31.0`.
