---
title: 0014 — Patchbay UI, modern web primitives and English localization
owner: TBD
sources:
  - frontend/src/styles.css
  - frontend/src/index.html
  - frontend/public/favicon.svg
  - frontend/src/app/app.config.ts
  - frontend/src/app/components/prompt-bar/prompt-bar.css
  - frontend/src/app/components/run-column/run-column.css
  - frontend/src/app/components/stage-section/stage-section.css
  - frontend/src/app/components/history-panel/history-panel.css
  - frontend/src/app/components/observatory-tooltip/observatory-tooltip.ts
  - backend/src/main/java/org/example/pipeline/PipelineRegistry.java
  - backend/src/main/java/org/example/agents/AgentRegistry.java
  - design/orkestra-patchbay/01-mesa-de-senal.html
verified: cf5f84e
status: current
---

# 0014. Patchbay UI, modern web primitives and English localization

- **Status:** accepted
- **Date:** 2026-12-30 (`cf5f84e`)
- **Deciders:** the user (project maintainer)
- **Affects:** `frontend/src/**`, `backend/src/**`, `design/system.md`, `design/orkestra-patchbay/`, `README.md`, `README.es.md`. Supersedes the `#0D0D11`/amber token values of [0010](0010-muted-semantic-color-palette.md) and the `928px` flat reading-column split of [0011](0011-reading-column-interface.md) while keeping dark-only ([0012](0012-dark-only.md)), the navigation-only top bar ([0008](0008-pages-with-one-job-and-a-navigation-only-top-bar.md)), and honest Observatory rules ([0009](0009-observatory-compares-models-by-latency-and-completion.md)).

## Context

- After [0011](0011-reading-column-interface.md), `/historial` and `/historial/:id` still rendered in the older full-width layout while `/` and `/observatorio` used a `928px` flat column, creating two clashing visual languages.
- Live visual review showed the flat `#0D0D11` + amber palette felt too generic, the 3-shade green history bar did not distinguish individual stages at a glance, the Observatory model palette wrapped at 3 models, and the Workbench `Copy` control was hard to spot.
- The user also wanted the product interface and pipeline catalog in English (instead of maintaining an ES/EN toggle) so the project reads cleanly for international audiences without mixed-language strings.

## Decision

1. **Unified `1040px` Patchbay ("Signal Bench") layout:** All four routes (`/`, `/historial`, `/historial/:id`, `/observatorio`) share `.reading-column` (`--column-width: 1040px`) with stratified warm slate-carbon surfaces (`#131513` chassis with subtle ambient wash and dot-matrix texture, `#1C1F1B` decks, `#232722` deck headers, `#101210` recessed code/race wells, `#323730` hairline rails, `#5A6256` control borders) and pale brass (`#D8C27A` with `#131513` ink) as the single active/primary CTA accent.
2. **Shared stage & model color identity:** Stages use 3 distinct muted colors (`#6EA8E6` blue, `#A98BDB` violet, `#55BFC2` teal) consistently across Workbench, Replay, and History stacked bars; Observatory models expand from 3 to 5 distinct hues and SVG shapes (`○ □ △ ◇ ⬡`).
3. **Brand mark & Workbench ergonomics:** Replace the 3-square logo with the segmented "O" circuit mark in `topbar.html` and `favicon.svg`; simplify the Workbench tab title to `Orkestra`; adopt the 2-column Command Deck in `prompt-bar` and move stage `Copy` to a bordered top-right button.
4. **Modern web platform primitives:** Adopt `popover="hint"` + CSS Anchor Positioning (`@supports (position-area: block-start)` with `placeTooltip()` fallback), `field-sizing: content`, progressive `appearance: base-select`, `interpolate-size: allow-keywords`, Angular `withViewTransitions()`, Container Queries, `color-mix(in oklab, ...)`, and `@media (forced-colors: active)` fallbacks.
5. **Full English localization:** Translate all user-facing strings in both the Java backend (`PipelineRegistry`, `AgentRegistry`, system prompts, HTTP/Ollama errors) and the Angular frontend (`lang="en"`, `en-US` dates, UI copy, presets, ARIA labels) while keeping all API IDs, endpoints, status enums, and route paths unchanged.

## Alternatives considered

| Option | Why not |
|---|---|
| Keep Spanish UI and add an ES/EN toggle | Adds top-bar chrome against [0008](0008-pages-with-one-job-and-a-navigation-only-top-bar.md) and doubles translation maintenance across backend catalog and frontend. |
| Keep `#0D0D11` + amber flat column | Felt generic during live review and left `/historial` visually split from `/`. |

## Consequences

- **Good:** Single cohesive instrument identity across all 4 routes; zero CSS duplication (`.column` and `.selw` removed); 5 non-colliding Observatory models; native top-layer tooltip & transitions with progressive degradation; consistent English UX (`63/63` backend tests and `311/311` frontend tests passing).
- **Bad:** Route URL paths (`/historial`, `/observatorio`) stay Spanish for backward compatibility with existing tests and links; initial Angular bundle slightly exceeds the `500 kB` warning budget (`500.51 kB`).
- **Follow-ups:** Optional minimal chassis footer bar deferred for a later iteration.
