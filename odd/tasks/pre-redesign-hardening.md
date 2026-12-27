# Pre-redesign hardening (CI, frontend tests, component split)

Objective: Add a safety net before the UI redesign. That means CI for backend and frontend, behavior tests for the critical frontend flows, and splitting the monolithic `app.ts` into components with no visual change.
Branch: `feat/pre-redesign-hardening` (from `feat/angular-frontend` @ `edc3c7a`) | Runners: `mvn -f backend/pom.xml test`, `pnpm --dir frontend test --watch=false`, `pnpm --dir frontend build`.

## Specs

- **S1 (CI with tests):** "CI con tests ... un pipeline que corra `pnpm test`, `pnpm build` y `mvn test` en cada push" and "Además te da el badge verde para el portfolio." The pipeline runs a GitHub Actions workflow on push and pull_request, with a backend job (JDK 21, `mvn -f backend/pom.xml test`) and a frontend job (Node 22, pnpm from `packageManager`, `pnpm install --frozen-lockfile`, `pnpm test --watch=false`, `pnpm build`). Add the CI badge to `README.md` and `README.es.md`.
- **S2 (Frontend behavior tests):** "Tests sobre el comportamiento crítico del frontend: streaming, cancelar a mitad de ejecución, guardado en el historial, estados de error." Tests use the public interface (component DOM, service API) with mocked `fetch`/HTTP and no real backend.
- **S3 (Split `app.ts` into components, no visual change):** "Partir `app.ts` (513 líneas) en componentes ... editor del prompt, rail de etapas, salida de cada etapa, historial ... sin cambio visual, así que los tests deberían seguir en verde." Rendered DOM, CSS behavior and accessibility stay equivalent, and the S2 tests pass unchanged.
- Out of scope (deferred): contrast fixes (`.danger-btn`, `--text-muted`, `theme-color`), which go into the redesign; renaming `org.example` and `agentesIA`; the compose healthcheck; the redesign itself (the user picks 01, 02 or 03 from `design/orkestra-workbench/` later).

## Tasks

- [x] **T1** (`S1`) — route: `gentle-ai-worker` — GitHub Actions CI workflow + README badges. Risk: item 5 (CI) | Commit: `894eb06` + follow-up (see L6)
- [x] **T2** (`S2`) — route: `gentle-ai-worker` — Frontend behavior tests for streaming, mid-run cancel, history persistence, error states. Risk: none | Commit: `d3b3922`
- [ ] **T3** (`S3`) — route: `gentle-ai-worker` — Extract components from `app.ts`/`app.html`/`app.css` with no visual change; S2 tests stay green. Risk: item 6 (visual regressions not fully covered by tests) | Commit: —

## Log

- **L1:** User request verbatim: "primero esto, luego cuando terminemos y lleguemos al rediseño te digo cual de los 3 implementamos" (it approves the proposed order: CI → frontend tests → split `app.ts` without visual change → choose design → redesign).
- **L2:** Design directions are in `design/` (untracked, not part of this feature's commits unless the user asks).
- **L3:** T1 committed `894eb06`. The native review was approved and closed (lineage review-afcf757f1649e0bd), with advisory R4-001 asking for `timeout-minutes`. The independent verifier met S1 and flagged R1 (Node 22 patch must be >=22.22.3, fix with `check-latest: true`). Both go in a follow-up commit.
- **L4:** T2 committed `d3b3922`: 9 behavior tests, 12/12 green and the build passes. Constraint for T3: the tests query by role/label plus the `.run-summary` class, which must be preserved. Product gap for the redesign: a catalog load failure has no retry.
- **L5:** Slice note: the branch sits on unpublished `feat/angular-frontend` commits, so the diff against origin/main is far above 400 lines. Choose the delivery shape (stack on the angular-frontend PR) at publish time.
- **L6:** T1 follow-up added `timeout-minutes: 20` to both jobs (R4-001) and `check-latest: true` to setup-node (R1). Remaining proof: the first GitHub Actions run, once the user pushes.
