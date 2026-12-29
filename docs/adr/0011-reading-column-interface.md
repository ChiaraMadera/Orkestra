---
title: 0011 — Reading column interface
owner: TBD
sources:
  - frontend/src/styles.css
  - frontend/src/app/pages/workbench-page/**
  - frontend/src/app/pages/observatory-page/**
  - frontend/src/app/components/prompt-bar/**
  - frontend/src/app/components/run-column/**
  - frontend/src/app/components/stage-section/**
  - frontend/src/app/components/observatory-filters/**
  - frontend/src/app/components/observatory-stage/**
  - frontend/src/app/components/observatory-race/**
  - frontend/src/app/components/observatory-sparkline/**
  - frontend/src/app/components/observatory-tooltip/**
  - frontend/src/app/components/observatory-data/**
  - frontend/src/app/components/topbar/**
  - frontend/src/app/core/utils/observatory.ts
  - frontend/src/app/core/utils/stage-row.ts
  - design/orkestra-conceptos/**
  - odd/tasks/observatorio.md
verified: 03ee780
status: current
---

# 0011. Reading column interface

- **Status:** accepted
- **Date:** 2026-12-29 (Workbench `79ce9ba`; Observatorio `03ee780`; earlier panel versions `e7a13ae` and `83136f6`)
- **Deciders:** the user (project maintainer), on the parent agent's proposal of two concepts (S10, L14, L17, L21 in `odd/tasks/observatorio.md`)
- **Affects:** the Workbench (`/`) and the Observatorio (`/observatorio`) in the Angular frontend; `frontend/src/styles.css`. Supersedes the layout of [0007](0007-instrument-console-ui.md) and the page structure of the Observatorio in [0009](0009-observatory-compares-models-by-latency-and-completion.md).

## Context

- After the Observatorio had been built twice as panels (artboard 01 with the "Instrumentos" and "Lectura" side panels, `e7a13ae`; artboard 04 with chart bands and a by-model / over-time toggle, `83136f6`), the user said (S10, L14, verbatim): "toda la aplicacion en si me hace ruido, siento que podemos hacer algo mejor que un panel generico". Earlier (L13): "siento que hay mucha informacion y el usuario promedio no sabria donde mirar".
- For the Observatorio the user wants to understand three things in 5 seconds (S10, "Las tres cosas"): which model is faster, which one fails less, and how that changed over time.
- The parent proposed two genuinely different concepts, each with the Workbench and the Observatorio, and designed them in the canvas (`design/orkestra-conceptos/`). S10 forbids dashboard clichés: no side panels with tables, no KPI tiles, no card grids.
- The user did not write "concept 1": the choice is read from the canvas handoff of the concept 1 Workbench artboard (L17: "Implement the design artboard design/orkestra-conceptos/01-columna-workbench.html") and from "unificaA", read as "unifica" (L21, S12), which asked for the Observatorio to follow the same language.

## Decision

We will build the whole app as concept 1, "Columna y carreras" (S10, S12): one centered reading column, read top to bottom, the answer first and the evidence under it.

- **The Workbench is one column** (`pages/workbench-page/`): the prompt, one controls line (the Pipeline | Agente tabs, the model select, the pipeline or agent select, and Ejecutar · Ctrl+Enter or Cancelar), the Ejemplos only while idle, then the run: one disclosure section per stage on a shared time axis (`run-column`, `stage-section`, `core/utils/stage-row.ts`). The running stage is amber and expands by itself; completed stages fold to a preview; a pending stage shows its predicted window from the history medians. The page title is an `h1` with `.sr-only`, only for assistive technology and the skip link (S11, L20).
- **The Observatorio is the same column** (`pages/observatory-page/`, `<main class="reading-column">`): the filters as an editable sentence (two quiet selects, pipeline and period); per stage the sentence "Mejor: <modelo> · <mediana> · n=<n>", plus a gray clause "<modelo> es más rápido, pero completa <80 %" when a faster model with n ≥ 3 was excluded by the 80 % rule; one "carrera" row per model with a bar from 0 to the median, a point per run, ✕ for failed and a hollow □ for cancelled steps; a trend line with its change in seconds and the completion rate; a tooltip per point; and the exact numbers and the "Bitácora" folded under "Ver datos".
- **Trend** (`trendDelta`, `MIN_TREND_SAMPLES = 4`): the median of the recent half of the completed steps minus the median of the older half (the recent half takes the odd one out); with fewer than 4 completed steps it shows "—".
- **Wording:** the sentence and the row tag say "Mejor", never "Más rápido", because the lowest median is not always the winner (L15, S12).
- **"Falla menos" has no declared winner.** Reliability is read in the completion column, which turns red with a ✕ under 80 % (`lowCompletion`; S12).
- **Shared styles:** `--column-width` (`928px`), `.reading-column`, `.quiet-select` and `.sr-only` live in `frontend/src/styles.css`. The Observatorio uses `.reading-column` and `.quiet-select`; the Workbench `.column` (`workbench-page.css`) repeats the same width, padding and breakpoint with the number written out, and the prompt bar has its own `.selw` underlined select with the same rules (the comment in `styles.css` says `.column` "puede adoptarla").
- **The by-model / over-time toggle, the model legend, the side panels and the status line were dropped** (L22). The "Instrumentos" and "Lectura" panels had already gone in L16.
- **The global top bar was kept** (brand and the links Workbench, Historial, Observatorio), not the in-column navigation of the artboard (L17, L18), so all pages stay consistent.

Differences from the artboard that were kept on purpose (L18): the Ejemplos sit under the controls while idle, an extra "Cancelada" phase, "Reintentar" after an error, and a dynamic 1-2-5 time axis.

## Alternatives considered

| Option | Why not |
|---|---|
| The panel dashboard of the first Observatorio designs (artboard 01 of `design/observatorio-carta/`: header, "Instrumentos" and "Lectura" side panels, chart, footer; built in `e7a13ae`) | Rejected by the user as "un panel generico" and "mucha informacion" (L13, L14); side panels with tables are what S10 rules out. |
| Artboard 04 bands (`design/observatorio-carta/04-observatorio-por-modelo.html`: chart-first bands, tooltip, "Ver datos", by-model and over-time views; built in `83136f6`) | It stayed inside the panel language; the user still was not convinced ("sigue sin convenserme", L14). It was kept as one more data point and was replaced when concept 1 was chosen (L22). |
| Concept 2, "Línea de tiempo con cabezal" (artboards `03-timeline-workbench.html` and `04-timeline-observatorio.html`): the app as tracks and a playhead | Not chosen (L22). It was not implemented; the artboards stay in `design/orkestra-conceptos/` as reference. > Inferred: the record does not give the user's reason for preferring concept 1 beyond the handoff in L17. |

## Consequences

- **Good:** both pages read top to bottom with the answer first; the Workbench and the Observatorio share one width, one control style and one visual language; the three questions of S10 map to the "Mejor" sentence, the completion column and the trend line.
- **Bad:** the History page and the run detail page (`/historial/:id`) were not redesigned: the run detail still uses the older waterfall and output components through `RUN_VIEW` (`pipeline-stage`, `output-panel`; L17 forbids changing it in this slice), so the app has two visual languages until they are. The column width and the quiet select exist twice (shared classes plus the Workbench copies). The trend needs at least 4 completed steps per model and stage; below that it is "—".
- **Follow-ups:** the Observatorio and the Workbench copies of the column and select styles could adopt the shared classes; History and run detail in the column language (not requested yet).
- Tests: `workbench.column.spec.ts` (Workbench column), `workbench.observatory.spec.ts` ("is one column: the filters, the stages and "Ver datos" inside the main, with no side panels, toolbar or status line"), `core/utils/observatory.spec.ts`.
