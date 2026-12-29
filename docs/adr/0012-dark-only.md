---
title: 0012 — Dark only
owner: TBD
sources:
  - frontend/src/styles.css
  - frontend/src/index.html
  - frontend/src/app/components/topbar/**
  - frontend/src/app/workbench.dark-only.spec.ts
  - odd/tasks/observatorio.md
verified: 03ee780
status: current
---

# 0012. Dark only

- **Status:** accepted
- **Date:** 2026-12-29 (`0b56965`)
- **Deciders:** the user (project maintainer), S11 in `odd/tasks/observatorio.md`
- **Affects:** every component through `frontend/src/styles.css`; the top bar; `frontend/src/index.html`. Supersedes the light-theme part of [0010](0010-muted-semantic-color-palette.md).

## Context

- Until this change the app had a light and a dark theme: a toggle in the top bar, a `ThemeService` with a persisted preference, and a light variant of every color token (S5 and S7 in `odd/tasks/observatorio.md` still mention the toggle; ADR 0010 recorded the light values and their contrast).
- The user, verbatim (S11, L19): "Tambien vamos a eliminar el boton de modo claro, dejamos todo en oscuro."

## Decision

We will ship the dark palette only (S11, L20):

- The theme button in the top bar, `ThemeService`, the pre-paint script and the light `theme-color` are removed; the persisted preference goes with them (L20). The top bar has only the brand and the three links (`topbar.html`).
- The 28 `--*-light` tokens are removed (L20). `:root` in `frontend/src/styles.css` declares only the `--*-dark` primitives and `color-scheme: dark`; the unsuffixed names (`--bg-canvas`, `--accent`, …) alias them with `var(--*-dark)`.
- `frontend/src/index.html` declares `<meta name="color-scheme" content="dark">` and `<meta name="theme-color" content="#0D0D11">`.
- The palette itself does not change: the roles and values of [0010](0010-muted-semantic-color-palette.md) stay for dark (L20: the computed colors before and after are identical in dark).
- Test: `workbench.dark-only.spec.ts` ("has no theme button: only the three navigation links"; "leaves no data-theme on the document and declares color-scheme "dark" in index.html"; "stylesheet is dark only: color-scheme dark, no light-dark(), no prefers-color-scheme, no light tokens").

## Alternatives considered

| Option | Why not |
|---|---|
| Keep both themes (the state before this change) | The user asked to remove the light mode (S11). It meant a second set of tokens whose contrast had to be measured and kept in sync with `design/system.md` (ADR 0010). |

## Consequences

- **Good:** one palette to design, measure and document; no persisted preference and no pre-paint script; the component CSS consumes one set of tokens.
- **Bad:** there is no light option for people who need one. > Inferred: nothing in the repository records a requirement for it. `<meta name="color-scheme" content="dark">` means the browser renders form controls and scrollbars dark regardless of the system setting.
- **Follow-ups:** none recorded. The contrast notes of ADR 0010 and the NFR table for the light variants no longer apply ([NFR](../architecture/nfr.md#accessibility)).
