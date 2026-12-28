# Redesign: Instrument console (design 03)

Objective: Implement design direction `design/orkestra-workbench/03-consola-de-instrumentos.html` in the Angular frontend, using the tokens in `design/system.md`. The redesign also closes the gaps deferred by `odd/tasks/pre-redesign-hardening.md` (L8).
Branch: `feat/redesign-instrument-console` (from `main` @ `ecf3374`) | Runners: `mvn -f backend/pom.xml test`, `CI=true pnpm --dir frontend test --watch=false`, `pnpm --dir frontend build`.

## Specs

- **S1 (Implement design 03):** "Vamos a ir con la propuesta 03." The artboard `design/orkestra-workbench/03-consola-de-instrumentos.html` is the visual spec. Its tradeoff (verbatim): "Prioriza datos: cascada de latencias con mediana de corridas anteriores, marcador de 'ahora' e historial en tabla con reparto de ms por etapa, para detectar regresiones de modelo o prompt de un vistazo; a cambio la salida de código queda en un panel secundario y la tabla necesita scroll horizontal en pantallas angostas." Map its parts onto the existing components (`frontend/src/app/components/*`) and styles; do not paste artboard HTML verbatim. Colors, type, spacing, radius and shadows come from `design/system.md` and `frontend/src/styles.css`, and the palette is kept. Existing behavior is preserved: streaming, cancel, history, saved-run detail, agent mode, theme toggle, Ctrl/Cmd+Enter, a single live region, and WCAG AA.
- **S2 (Per-stage durations in history):** the history table shows the "reparto de ms por etapa" for every run, and the waterfall shows the "mediana de corridas anteriores". `GET /api/runs` summaries currently only carry `totalDurationMs`, so they gain an additive, optional per-step breakdown. The existing fields are unchanged, and there is no N+1 detail fetching.
- **S3 (Store API hardening, deferred R2-004):** `WorkbenchStore` exposes read-only signals with explicit setter/transition methods. Components never call `.set` on store state.
- **S4 (Robustness gaps, deferred A1 plus catalog retry):** an in-flight stream is aborted when the workbench is destroyed, and a catalog load failure offers a retry action that clears the alert on success.
- **S5 (Contrast fixes, deferred):** `.danger-btn` text on `--status-err` (~2.8:1) and `--text-muted` on the dark canvas (~4.3:1) reach WCAG AA, and the light `theme-color` in `frontend/src/index.html` matches `--bg-canvas-light`.

## Tasks

- [ ] **T0** — route: parent — Commit `design/` (system sync + 3 directions) as the visual reference. Commit: —
- [x] **T1** (`S2`) — route: `gentle-ai-worker` — Backend: additive per-step durations on run summaries + frontend model field. Risk: none (additive optional field) | Commit: `40f5af3` + follow-up (L5)
- [x] **T2** (`S3`, `S4`) — route: `gentle-ai-worker` — Store read-only API, abort on destroy, catalog retry (logic + minimal UI hook), tests. Risk: none | Commit: `9d07a7a` + follow-up (L6)
- [x] **T3** (`S1`, `S5`) — route: `gentle-ai-worker` — Shell, layout grid, topbar/composer/header per design 03, contrast fixes. Risk: none | Commit: `4110704`
- [x] **T4** (`S1`, `S2`) — route: `gentle-ai-worker` — Latency waterfall (stages vs. median of previous runs, "ahora" marker) and stage output as a secondary panel. Risk: none | Commit: —
- [x] **T5** (`S1`, `S2`) — route: `gentle-ai-worker` — History as a table with per-stage ms breakdown, narrow-screen scroll. Risk: none | Commit: —

## Log

- **L1:** User request verbatim: "Listo, mergeado y la main actualizada en local. Vamos a ir con la propuesta 03."
- **L2:** Decision (parent): `RunSummaryDto` has no per-step durations (`frontend/src/app/core/models/api.models.ts:56-62`), so S2 adds an optional breakdown to the summary endpoint instead of fetching every run's detail. Deferred inputs come from `odd/tasks/pre-redesign-hardening.md` L4/L8. The design handoff was requested via gentle_design implement for `orkestra-workbench/03-consola-de-instrumentos.html`.
- **L3:** T1 committed `40f5af3` and T2 committed `9d07a7a` (18/18 green). The native review over ffc0eaa..9d07a7a was approved and closed (lineage review-188b15da0c4fffb1), with advisories to address in follow-ups: R3-002/R4-002 (the IN clause grows with history size; use a join or subquery instead), R3-003/R4-001 (catalog retry must also refresh history), and R3-001 (LAZY readers outside a transaction; the verifier is checking).
- **L4:** T3 committed `4110704`: 22/22 green, rendered at 1440/860 with no backend. Contrast: `.danger-btn` 6.42:1 (dark), `--text-muted-dark` #768195 4.98:1 on the canvas, light theme-color #F6F5F0. Open for T5: the light `--accent` used as text is 3.87:1 ("Nueva ejecución"); light `--text-muted` is 4.43:1. Not implemented: Esc to cancel, the "cargado" preset marker.
- **L5:** T1 follow-up: the step summaries now come from one parameter-free join query (still 2 SELECTs, constant size), the ordering test is deterministic, and the verifier regression tests are added. Backend 61/61 green.
- **L6:** T2 follow-up: a successful catalog retry also refreshes the history, and a failed history refresh keeps the current list. 24/24 green. Open for T5: when the first history load fails, it shows "Sin corridas guardadas" instead of an error state.
- **L7:** T4: a latency waterfall (rows as buttons, "ahora" marker, median ghost bars from previous COMPLETED steps, no invented numbers) and an output panel next to the history. 48/48 green, rendered against a mock API. The unused stage-rail component is removed. Not done from the artboard: numbered stage buttons, the median tick line, the Transcurrido/Etapa/Mediana summary row.
- **L8:** T5: the history is a semantic table (caption, scope headers, ms per stage position, "—" plus "No disponible" for missing values, status as icon plus word), with loading, empty and error states plus a retry, and a labelled scroll region with a hint on narrow screens. Light tokens: accent #9c5a0b (4.96:1), accent-hover #7f4708, text-muted #636a77 (4.99:1). This closes the L4 and L6 items. 54/54 green, rendered at 1440, 1100 and 600 px. Pending: sync `design/system.md` with the new light tokens.
- **L9:** design/system.md and system.html synced with the new tokens (0 mismatches against styles.css). Feature closed: backend 61/61, frontend 54/54, build OK. Native review was approved for the high-risk slices (T1 + T2); the remaining slices were assessed as medium risk with review not due.
