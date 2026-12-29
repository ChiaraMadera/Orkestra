# History page and run detail route

Objective: Move the run history out of the workbench into its own page, and give each saved run its own URL, so the workbench gets the full screen. These are steps 1–2 of the approved plan; step 3 (Observatorio: trends and comparison) gets a canvas design first.
Branch: `feat/history-page` (stacked on `chore/self-host-fonts` @ `de808bd`) | Runners: `CI=true pnpm --dir frontend test --watch=false`, `pnpm --dir frontend build`.

## Specs

- **S1 (History on its own page):** "que te pareceria separar el historial y ponerlo en una nueva pagina y dejar mas espacio para lo principal?" Approved plan, quoted from the parent: "Rutas `/` y `/historial`, el workbench a pantalla completa, un acceso discreto arriba y el aviso 'Guardada · Ver en historial'". `/` is the workbench without the history table (specification + waterfall + output, using the freed space); `/historial` holds the existing history table unchanged in behavior (groups, stacked bars, states, retry, refresh). The top bar has a discreet access "Historial · N ejecuciones" (N is the current count) showing the last run's status. After a run is saved, a polite notice "Guardada · Ver en historial" with a link appears in the workbench. The median waterfall keeps working on `/` (it uses history data, not the table).
- **S2 (Run detail with its own URL):** "El detalle de una ejecución con su URL … abrir una ejecución vieja te pisa el workbench." `/historial/:id` shows a saved run (banner, waterfall, stage outputs) on its own page, deep-linkable and reload-safe, with a back link to `/historial`. Opening a run from the table navigates there. The workbench state (prompt, mode, target, model, an in-progress run) is never overwritten by viewing a saved run, and is preserved when navigating between routes. An unknown id shows a not-found state with a link back.
- **S3 (Navigation accessibility):** each route sets `document.title`; focus moves to the page heading on navigation; the single live region is kept; links are real links (`routerLink`), with keyboard access and the active route indicated.

## Tasks

- [x] **T1** (`S1`, `S3`) — route: `gentle-ai-worker` — Router, `/` workbench full width, `/historial` page, top-bar access, saved notice, tests. Risk: none | Commit: see L2
- [x] **T2** (`S2`, `S3`) — route: `gentle-ai-worker` — `/historial/:id` detail page, workbench state preserved, not-found state, tests. Risk: none | Commit: see L3

## Log

- **L1:** User, verbatim: "que te pareceria separar el historial y ponerlo en una nueva pagina y dejar mas espacio para lo principal? No lo hagas, estamos charlando. Hagamos algo piolax" → "Que harias vos?" → "empecemos entonces". Order: self-host fonts (done, `de808bd`; native review approved, verifier met all 6 points), then this feature (steps 1–2), then the Observatorio design in the canvas (step 3), and comparing two runs later.
- **L2:** T1: router (`/`, `/historial`, `**`), workbench full width, top-bar "Historial · N" link, saved notice plus announcement, focus and title on navigation, shared ErrorBanner. 99/99 green, rendered at 1440/760 against the real backend. The initial bundle is 415 kB (was 288 kB; router plus the bundled font CSS). The saved notice was not rendered live (it needs a real LLM run).
- **L3:** T2: `/historial/:id` detail page with page-local `SavedRunView` via the `RUN_VIEW` token (the workbench store is untouched), rows as routerLinks, not-found and error states, "Usar esta especificación". The workbench saved-run mode was removed. 107/107 green, deep link and reload rendered against the real backend. Follow-up pending: the duplicated heading on /historial (h1 "Historial de ejecuciones" plus h2 "Historial").
- **L4:** Follow-up: /historial has a single visible h1, with the count and "Actualizar" in its row; the table region is labelled by the h1. 108/108 green.
- **L5:** Design system re-synced. Observatorio designs in `design/observatorio/` (01 stage × model matrix, 02 trends per stage, 03 ranking with distribution). They answer "Qué modelo rinde mejor por etapa": latency median plus completion rate, n shown, n<3 marked insufficient. Pending: the user chooses one; also decide whether the Observatorio replaces or sits next to Historial.
