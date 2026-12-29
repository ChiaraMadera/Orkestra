---
title: 0008 — Pages with one job and a navigation-only top bar
owner: TBD
sources:
  - frontend/src/app/app.ts
  - frontend/src/app/app.html
  - frontend/src/app/app.routes.ts
  - frontend/src/app/components/topbar/**
  - frontend/src/app/components/prompt-bar/**
  - frontend/src/app/core/state/workbench.store.ts
  - frontend/src/app/pages/**
  - odd/tasks/observatorio.md
verified: 03ee780
status: current
---

# 0008. Pages with one job and a navigation-only top bar

- **Status:** accepted
- **Date:** 2026-12-29 (design `52608bc`; top bar and Especificación column `8be4c56`; `/observatorio` route `e7a13ae`)
- **Deciders:** the user (project maintainer), on the parent agent's proposal (S7 and L4 in `odd/tasks/observatorio.md`)
- **Affects:** Angular frontend: `App`, `Topbar`, `Composer`, `WorkbenchStore`, the four routed pages

## Context

- The history already had its own page and router before this feature (`72c0abc`, `50ed8af`), but the top bar still carried the mode switch (Pipeline/Agente), the model select and the history link with its count.
- The Observatorio needed a place. The parent showed only its artboard, and the user asked (L4, verbatim): "y en que parte le usuario ingresa el prompt ? Porque solo me mostraste una pantalla, lo ideal seria no saturar todo en una sola pagina". The user then chose "Diseñar el flujo completo": the three screens in the canvas before implementing (L4). They approved them with "aprobado" (L7).

## Decision

We will have four pages, each with one job (S7, `frontend/src/app/app.routes.ts`):

| Route | Page | Job |
|---|---|---|
| `/` | Workbench | The only page where the prompt is written, and where a run streams. |
| `/historial` | History | Browse saved runs, grouped by target. |
| `/historial/:id` | Run detail | Read one saved run. |
| `/observatorio` | Observatorio | Compare models per stage ([ADR 0009](0009-observatory-compares-models-by-latency-and-completion.md)). |

And:

- **The top bar is navigation only** and identical on every page: brand, the links Workbench, Historial and Observatorio (`aria-current="page"` on the current one) and the theme toggle on the right (`topbar.html`; test `workbench.navigation.spec.ts`, "is navigation only…", "is identical on every page").
- **The mode switch and the model select move into the Especificación column**, next to the prompt (`composer.html`; test "holds the mode switch, model, target, prompt, examples and run button, in that order").
- **The store is provided once, at `App`** (`providers: [WorkbenchStore, …]` in `app.ts`), so the workbench state (prompt, mode, target, model, a run in progress) survives route changes. Saved runs are viewed on their own page and are never loaded into the store (doc comment of `WorkbenchStore`).
- **Each page owns its filters.** The Observatorio's pipeline and period filters live in the chart header, so the page has no extra row (S7).
- Every route has a document title and a single `h1`; on navigation after the first load, focus moves to the new page's heading (`App.mainHeadingId`, `App.focusMainHeading`). Any unknown path redirects to `/` (`app.routes.ts`).

## Alternatives considered

| Option | Why not |
|---|---|
| Keep the history inside the workbench | The workbench would keep carrying the prompt, the waterfall, the output and the history at once; the user asked to avoid "saturar todo en una sola pagina" (L4). The history had already moved out in `72c0abc`. |
| A single page with everything (including the Observatorio) | Same objection, and the Observatorio artboard alone left unanswered where the prompt is written (L4). |

## Consequences

- **Good:** each screen can be read at a glance; the prompt has one home; a run keeps streaming while the user looks at the history or the Observatorio (> Inferred: because the store is not destroyed on route change; the code comment states that state survives route changes, and no test in the list above exercises a run across navigation).
- **Bad:** the store lives as long as the app, so its state is never reset by navigating; the shell has to move focus and the skip-link target per route (`App.mainHeadingId`, `skipLabel`).
- **Follow-ups:** none recorded.

## Update 2026-12-29: column and dark only

The decision above is kept as written; two parts of its wording changed in the code.

- **The Especificación column was replaced by the prompt bar** ([ADR 0011](0011-reading-column-interface.md)). The mode switch and the model select are still next to the prompt, now on one controls line below the textarea: the Pipeline | Agente tabs, the model select, the target select and Ejecutar · Ctrl+Enter or Cancelar (`components/prompt-bar/prompt-bar.html`; test `workbench.navigation.spec.ts`, "holds the prompt, then the mode tabs, model, target and run button on one controls line, then the examples"). `components/composer/` no longer exists.
- **The theme toggle no longer exists** ([ADR 0012](0012-dark-only.md)): the top bar has the brand and the three links (`topbar.html`).
- The Observatorio's filters are now an editable sentence at the top of its column instead of a chart header (`observatory-filters`), and the Workbench `h1` is `.sr-only` (S11): it is still the skip-link and focus target (`App.mainHeadingId`).
- The store provided once at `App`, the four routes and the one-job-per-page rule are unchanged (`app.ts`, `app.routes.ts`).
