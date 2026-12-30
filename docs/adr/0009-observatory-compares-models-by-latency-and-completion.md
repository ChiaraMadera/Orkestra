---
title: 0009 — The Observatorio compares models by latency and completion
owner: TBD
sources:
  - frontend/src/app/core/utils/observatory.ts
  - frontend/src/app/pages/observatory-page/**
  - frontend/src/app/components/observatory-chart/**
  - frontend/src/app/components/observatory-stage/**
  - frontend/src/app/components/observatory-race/**
  - frontend/src/app/components/observatory-data/**
  - odd/tasks/observatorio.md
verified: 03ee780
status: current
---

# 0009. The Observatorio compares models by latency and completion

- **Status:** accepted
- **Date:** 2026-12-29 (seed `b059955`, later removed; helpers `3360dc9`; page `e7a13ae`)
- **Deciders:** the user (project maintainer: "hace lo recomendable", S3), on the parent agent's proposal
- **Affects:** `/observatorio` in the Angular frontend; `GET /api/runs` (read only, see [0005](0005-run-summary-step-projection.md))

## Context

- The user rejected the first proposals (L1: "No me gusta nada las propuestas que hiciste, estaria bueno que hagamos un observatorio literal"). The three earlier directions are in `design/observatorio/`, which is **untracked** (not in the repository history, so not linked here); L2 and L7 record that they were rejected and kept for reference only.
- The page must answer one question: which model performs best per pipeline stage. Vocabulary (S1): every run is an observation, every model an instrument, every stage a band ([glossary](../glossary.md#observatorio)).
- The persisted data has the status and duration of each step and nothing about the quality of the output: `GET /api/runs` returns `steps[]` with `stepId`, `agentId`, `status`, `durationMs` (ADR 0005, `ApiDtos`).
- The user answered the parent's four confirmation questions with "de todo lo que me preguntas para confirmar, hace lo recomendable." (S3), which included a dev-only seed in a separate database (removed later, see the update below).

## Decision

We will compare models with the two signals the data has, latency and completion, and nothing else (S4, `core/utils/observatory.ts`):

- **Per stage and model** the page computes: the median and the quartiles (p25, p75; type-7 quantiles, L9) of the durations of the **COMPLETED** steps; `n`, the number of those steps; the completion rate, completed over observed (completed, failed and cancelled). `n` is shown wherever a number is shown.
- **"Mejor"** (`pickBest`): among the models with `n ≥ 3` and at least 80 % of their steps completed (`MIN_SAMPLES`, `MIN_RATE`, `eligible`), the lowest median wins. Ties break by the higher completion rate, then the higher `n`, then the model name. Otherwise the stage shows a reason: "n<3: insuficiente", "Ninguno llega a 80 %" or "Sin datos" (`noBestText`). The rule is shown on the page as one short line.
- **No quality score.** The page never combines latency and completion into an invented number (S4).
- **Source:** the frontend computes everything from `GET /api/runs` (`steps[]`); there is no backend contract change (S4). The period filter is 7 days, 30 days or all; the default is 30 days.
- **Dev seed (S5): removed.** Update 2026-12-29: the dev seed described here was removed at the user's request (L12: "cerra las seeds, osea eliminalas ni mistral tengo instalado"; "sacala, que se quede con lo que se guarda en el localstorage o en h2"); the page is demonstrated with real runs only. Originally, `DevSeedRunner` (`@Profile("seed")`) inserted 60 sample runs under the Spring profile `seed`, in a separate H2 file. Its code, tests and `application-seed.properties` no longer exist.

## Alternatives considered

| Option | Why not |
|---|---|
| The three earlier directions in `design/observatorio/` | Rejected by the user (L1, L2). They are untracked; this ADR does not describe their content. |
| A single quality score per model | The data has no quality signal, and S4 forbids "an invented score". |

## Consequences

- **Good:** every number on the page can be traced to persisted steps and to a visible `n`; every number comes from real runs, never from sample data.
- **Bad:** the ranking says nothing about output quality: a fast model that writes poor code wins. > Inferred: failed steps do not enter the median (only COMPLETED ones do), so completion only matters through the 80 % gate and the tie-break. `GET /api/runs` returns at most 500 runs by default ([0005](0005-run-summary-step-projection.md)), so the page reads that window on every load and older runs drop out of the ranking.
- **Open question:** the page needs a few real runs with at least two local models, and n ≥ 3 per stage and model, to say anything; until then it shows "n<3: insuficiente".

## Update 2026-12-29: the page is now the column of 0011

The decision above is kept as written. The page is the reading column of [ADR 0011](0011-reading-column-interface.md); the S4 rule is unchanged (`MIN_SAMPLES = 3`, `MIN_RATE = 0.8`, `eligible`, `pickBest` in `core/utils/observatory.ts`). What changed around it, found in the code:

- The "Instrumentos" panel, the "Carta de observación", the "Lectura" panel and the status line no longer exist. Per stage the page shows the sentence "Mejor: <modelo> · <mediana> · n=<n>" (`bestSentence`), with a gray clause when a faster model with n ≥ 3 was excluded by the 80 % rule (`fasterExcluded`), and one "carrera" row per model.
- When there is no winner the sentence reads "Sin ganador: pocas ejecuciones (n<3)", "Sin ganador: ninguno llega a 80 % completadas" or "Sin datos" (`bestSentence`). `noBestText` (the wording quoted above) is still exported and tested but no template uses it. The rule is not shown as its own short line anymore.
- The quartiles, range and completion table per stage and the "Bitácora" now sit folded under "Ver datos" (`observatory-data`).
- New and not part of the ranking: a trend line per model and stage (median of the recent half minus the median of the older half; "—" under 4 completed steps) and the completion rate, red with ✕ under 80 %. There is still no quality score.
