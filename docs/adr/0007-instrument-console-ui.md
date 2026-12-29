---
title: 0007 — Instrument console UI
owner: TBD
sources:
  - design/orkestra-workbench/**
  - design/system.md
  - frontend/src/app/**
  - frontend/src/styles.css
  - odd/tasks/redesign-instrument-console.md
verified: bea759a
status: current
---

# 0007. Instrument console as the UI design

- **Status:** superseded by [0011](0011-reading-column-interface.md) for the layout of the Workbench (the waterfall panels and the output panel); accepted on 2026-12-27
- **Date:** 2026-12-27 (design directions `ffc0eaa`; implementation `4110704` to `25d1e24`; declutter `4cff78b`)
- **Deciders:** the user (project maintainer)
- **Affects:** Angular frontend (`frontend/src/app/components/*`, `WorkbenchStore`), `GET /api/runs` (see [0005](0005-run-summary-step-projection.md))

## Context

- The first Angular workbench was a two-column layout (spec S5 in `odd/tasks/angular-frontend.md`). `design/orkestra-workbench/design.json` set the goal of leaving the generic "AI app" look while keeping the Studio Obsidian palette.
- Three directions were drawn, each with its tradeoff in `design.json`.

## Decision

We will build the UI as direction 03, "Consola de instrumentos" (user: "Vamos a ir con la propuesta 03.", log L1 in `odd/tasks/redesign-instrument-console.md`): a latency waterfall per stage against the median of previous runs with an "ahora" marker, and the history as a table with the per-stage breakdown. Tokens come from `design/system.md` and `frontend/src/styles.css`.

After the user's feedback ("hay mucho texto y esta sobrecargado", L10) the console was decluttered (spec S6, L11 to L13): the output panel appears only when a run starts or a stage is selected; waterfall rows show name, bar and duration, with status only when running, failed or cancelled; the median is a ghost bar with its value on hover/focus; the history shows seconds and a stacked bar per run; the elapsed time appears only in the right column; one duration format (`formatSeconds`).

## Alternatives considered

| Option | Why not (tradeoff from `design.json`) |
|---|---|
| 01. Terminal de trabajo | Densest and fastest with a keyboard, but "la menos amigable para alguien nuevo" and depends on wide screens; on narrow ones the panels stack and the simultaneous view is lost. |
| 02. Informe técnico | Reads a run as a document, good for sharing and review, but "muestra menos a la vez, requiere scroll para comparar etapas y es más lento para iterar muchas corridas seguidas". |

## Consequences

- **Good:** model or prompt regressions are visible at a glance through stage latencies against the median (`design.json`, direction 03).
- **Bad:** the code output is a secondary panel (tradeoff of 03). The median is computed in the frontend only from previous `COMPLETED` steps of the same pipeline, so stages without samples show no bar (README "Honest median waterfall").
- **Follow-ups:** artboard parts not built, recorded in L4 and L7: Esc to cancel, the "cargado" preset marker, numbered stage buttons, the median tick line and the Transcurrido/Etapa/Mediana summary row.

## Update 2026-12-29: layout superseded by 0011

The decision above is kept as written. The user later found the whole app "un panel generico" (S10 in `odd/tasks/observatorio.md`), and [ADR 0011](0011-reading-column-interface.md) replaced the Workbench layout with one reading column: the waterfall and the output panel became one disclosure section per stage on a shared time axis (`run-column`, `stage-section`). What still stands from this ADR, found in the code: the history as a table grouped by target at `/historial` (`history-panel`), the waterfall and output components used by the run detail page (`pipeline-stage`, `output-panel`, which L17 of the spec says must not change), the median computed from previous `COMPLETED` steps (`core/utils/latency.ts`) and the tokens of `design/system.md`. The running stage of the column carries an amber live head at the end of its bar (`stage-section.css`, `.head`).
