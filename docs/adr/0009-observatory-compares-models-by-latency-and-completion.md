---
title: 0009 — The Observatorio compares models by latency and completion
owner: TBD
sources:
  - frontend/src/app/core/utils/observatory.ts
  - frontend/src/app/pages/observatory-page/**
  - frontend/src/app/components/observatory-chart/**
  - frontend/src/app/components/observatory-readout/**
  - backend/src/main/java/org/example/api/seed/DevSeedRunner.java
  - backend/src/main/resources/application-seed.properties
  - odd/tasks/observatorio.md
verified: e7a13ae
status: current
---

# 0009. The Observatorio compares models by latency and completion

- **Status:** accepted
- **Date:** 2026-12-29 (seed `b059955`; helpers `3360dc9`; page `e7a13ae`)
- **Deciders:** the user (project maintainer: "hace lo recomendable", S3), on the parent agent's proposal
- **Affects:** `/observatorio` in the Angular frontend; `GET /api/runs` (read only, see [0005](0005-run-summary-step-projection.md)); the Spring profile `seed`

## Context

- The user rejected the first proposals (L1: "No me gusta nada las propuestas que hiciste, estaria bueno que hagamos un observatorio literal"). The three earlier directions are in `design/observatorio/`, which is **untracked** (not in the repository history, so not linked here); L2 and L7 record that they were rejected and kept for reference only.
- The page must answer one question: which model performs best per pipeline stage. Vocabulary (S1): every run is an observation, every model an instrument, every stage a band ([glossary](../glossary.md#observatorio)).
- The persisted data has the status and duration of each step and nothing about the quality of the output: `GET /api/runs` returns `steps[]` with `stepId`, `agentId`, `status`, `durationMs` (ADR 0005, `ApiDtos`).
- The user answered the parent's four confirmation questions with "de todo lo que me preguntas para confirmar, hace lo recomendable." (S3), which included a dev-only seed in a separate database.

## Decision

We will compare models with the two signals the data has, latency and completion, and nothing else (S4, `core/utils/observatory.ts`):

- **Per stage and model** the page computes: the median and the quartiles (p25, p75; type-7 quantiles, L9) of the durations of the **COMPLETED** steps; `n`, the number of those steps; the completion rate, completed over observed (completed, failed and cancelled). `n` is shown wherever a number is shown.
- **"Mejor"** (`pickBest`): among the models with `n ≥ 3` and at least 80 % of their steps completed (`MIN_SAMPLES`, `MIN_RATE`, `eligible`), the lowest median wins. Ties break by the higher completion rate, then the higher `n`, then the model name. Otherwise the stage shows a reason: "n<3: insuficiente", "Ninguno llega a 80 %" or "Sin datos" (`noBestText`). The rule is shown on the page as one short line.
- **No quality score.** The page never combines latency and completion into an invented number (S4).
- **Source:** the frontend computes everything from `GET /api/runs` (`steps[]`); there is no backend contract change (S4). The period filter is 7 days, 30 days or all; the default is 30 days.
- **Dev seed (S5):** `DevSeedRunner` (`@Profile("seed")`) inserts 60 deterministic runs (`seed-001`…`seed-060`, `Random(42)`) across the 3 pipelines and 3 models (qwen3:8b, llama3.2:3b, mistral:7b) over 42 days, with some FAILED and CANCELLED steps and a model that improves over time. The profile uses its own H2 file, `./data/orkestra-seed` (`application-seed.properties`), so the real history in `./data/agentes-ia` is never touched. The default profile and the Docker image never seed (tests `DevSeedDefaultProfileTest`, `SeedPropertiesTest`). Run it with `mvn -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=seed`.

## Alternatives considered

| Option | Why not |
|---|---|
| The three earlier directions in `design/observatorio/` | Rejected by the user (L1, L2). They are untracked; this ADR does not describe their content. |
| A single quality score per model | The data has no quality signal, and S4 forbids "an invented score". |

## Consequences

- **Good:** every number on the page can be traced to persisted steps and to a visible `n`; the page can be demonstrated and screenshotted without real history.
- **Bad:** the ranking says nothing about output quality: a fast model that writes poor code wins. > Inferred: failed steps do not enter the median (only COMPLETED ones do), so completion only matters through the 80 % gate and the tie-break. `GET /api/runs` has no limit ([0005](0005-run-summary-step-projection.md), open question), so the page reads the whole history on every load.
- **Follow-ups:** `/api/runs` can return `[]` for an instant at startup under the seed profile, because the runner executes after the port opens (L3).
