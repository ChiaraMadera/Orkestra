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
- [ ] **T1** (`S2`) — route: `gentle-ai-worker` — Backend: additive per-step durations on run summaries + frontend model field. Risk: none (additive optional field) | Commit: —
- [ ] **T2** (`S3`, `S4`) — route: `gentle-ai-worker` — Store read-only API, abort on destroy, catalog retry (logic + minimal UI hook), tests. Risk: none | Commit: —
- [ ] **T3** (`S1`, `S5`) — route: `gentle-ai-worker` — Shell, layout grid, topbar/composer/header per design 03, contrast fixes. Risk: none | Commit: —
- [ ] **T4** (`S1`, `S2`) — route: `gentle-ai-worker` — Latency waterfall (stages vs. median of previous runs, "ahora" marker) and stage output as a secondary panel. Risk: none | Commit: —
- [ ] **T5** (`S1`, `S2`) — route: `gentle-ai-worker` — History as a table with per-stage ms breakdown, narrow-screen scroll. Risk: none | Commit: —

## Log

- **L1:** User request verbatim: "Listo, mergeado y la main actualizada en local. Vamos a ir con la propuesta 03."
- **L2:** Decision (parent): `RunSummaryDto` has no per-step durations (`frontend/src/app/core/models/api.models.ts:56-62`), so S2 adds an optional breakdown to the summary endpoint instead of fetching every run's detail. Deferred inputs come from `odd/tasks/pre-redesign-hardening.md` L4/L8. The design handoff was requested via gentle_design implement for `orkestra-workbench/03-consola-de-instrumentos.html`.
