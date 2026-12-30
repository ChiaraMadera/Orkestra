---
title: Non-functional requirements
owner: TBD
sources:
  - backend/src/main/java/org/example/config/Config.java
  - backend/src/main/java/org/example/client/OllamaClient.java
  - backend/src/main/java/org/example/api/web/PipelineExecutionController.java
  - backend/src/main/java/org/example/api/config/CoreConfig.java
  - backend/src/main/java/org/example/api/persistence/RunHistoryService.java
  - backend/src/main/java/org/example/pipeline/AgentPipelineExecutor.java
  - backend/src/main/resources/application.properties
  - backend/src/test/resources/application-test.properties
  - backend/pom.xml
  - backend/Dockerfile
  - frontend/Dockerfile
  - frontend/nginx.conf
  - frontend/package.json
  - frontend/angular.json
  - frontend/src/index.html
  - frontend/src/styles.css
  - frontend/src/app/components/prompt-bar/**
  - frontend/src/app/components/observatory-chart/**
  - frontend/src/app/components/observatory-race/**
  - frontend/src/app/components/observatory-data/**
  - frontend/src/app/components/observatory-log/**
  - frontend/src/app/pages/workbench-page/**
  - frontend/src/app/pages/observatory-page/**
  - frontend/src/app/app.ts
  - frontend/src/app/app.html
  - frontend/src/app/app.routes.ts
  - frontend/src/app/workbench.observatory.spec.ts
  - frontend/src/app/workbench.dark-only.spec.ts
  - docker-compose.yml
  - .github/workflows/ci.yml
  - odd/tasks/redesign-instrument-console.md
  - odd/tasks/observatorio.md
verified: 40d6304
status: current
---

# Non-functional requirements

Every value below is read from code or config, cited next to it. Where the repository sets no value, it stays `TBD` and appears under [Open questions](#open-questions). Orkestra has no stated SLOs; the numbers here are implementation limits, not agreed targets.

## Summary

| Area | Value | Source |
|---|---|---|
| Availability (SLO) | TBD (owner: TBD) | none; local single-user tool, see [scope](scope.md#non-goals) |
| LLM request timeout | 120 s default, overridable with `OLLAMA_TIMEOUT_SECONDS` (positive integer) | `Config.DEFAULT_REQUEST_TIMEOUT`, `Config.parseTimeout`, `application.properties` `ollama.timeout.seconds=120`, `docker-compose.yml` |
| LLM connect timeout | 10 s (also the request timeout of `GET /api/tags`) | `Config.CONNECT_TIMEOUT`, `OllamaClient.listModels` |
| LLM retries | 3 attempts on connection `IOException`, sleeping 200 ms × attempt between them; a timeout is not retried | `OllamaClient.MAX_ATTEMPTS`, `OllamaClient.sendWithRetry`; test `OllamaClientTest.timeoutLanzaExcepcionYNoReintenta` |
| SSE stream lifetime | 15 min (`SSE_TIMEOUT_MS = 15 * 60 * 1000`); on timeout the run is cancelled | `PipelineExecutionController.SSE_TIMEOUT_MS`, `emitter.onTimeout` |
| Proxy read timeout (Docker) | 900 s, matching the SSE lifetime | `frontend/nginx.conf` `proxy_read_timeout 900s` |
| Latency targets (p95) | TBD (owner: TBD) | none; durations are measured per step (`StepResult.durationMs`) but no target exists |
| Concurrency / scale limits | TBD (owner: TBD); one virtual thread per stream, no cap in code | `CoreConfig.streamingExecutor` (`Executors.newVirtualThreadPerTaskExecutor()`) |
| Data retention | TBD (owner: TBD); runs are never deleted by the application | `RunController` has no delete endpoint |
| Backups (RPO / RTO) | TBD (owner: TBD); none in the repository | — |
| Stored error message length | 1000 characters (longer ones are cut to 997 + `...`) | `RunHistoryService.truncateError`, `PipelineRunEntity.errorMessage` `@Column(length = 1000)` |
| CI job timeout | 20 min per job (backend, frontend, docker) | `.github/workflows/ci.yml` `timeout-minutes: 20` |

## Local-first and privacy

- **Backend outbound calls go only to Ollama.** `OllamaClient` is the only HTTP client in `backend/src/main/java` and it calls `ollama.url` (`/api/generate`) and the `/api/tags` path resolved against it (`OllamaClient.buildRequest`, `OllamaClient.listModels`). Defaults: `http://localhost:11434/api/generate` (`application.properties`), `http://host.docker.internal:11434/api/generate` in Docker (`docker-compose.yml`).
- **The browser makes no third-party calls.** IBM Plex Sans (400, 500, 600, 700) and JetBrains Mono (400, 500) come from the `@fontsource/ibm-plex-sans` and `@fontsource/jetbrains-mono` packages (`frontend/package.json`), imported through the `styles` array in `frontend/angular.json`; the build emits the `.woff2` files with hashed names and serves them from the app's own origin. `frontend/src/index.html` loads no external stylesheet.
- **Prompts and outputs are stored in plain text** in the local H2 file (`PipelineRunEntity.originalInput`, `StepRunEntity.output`).
- **No authentication.** Any client that reaches port 8080 can read every run (`RunController`). CORS restricts browser origins to `app.cors.allowed-origins` (`WebCorsConfig`), which is not an access control for non-browser clients.
- **H2 web console is off by default** (`application.properties`: `spring.h2.console.enabled=false`). It is opt-in for local development with `--spring.profiles.active=dev` (`application-dev.properties`), where it is served at `/h2-console` with user `sa` and an empty password. The datasource password itself is still empty, so do not run the `dev` profile on a reachable host.

## Cancellation and timeouts

- The browser cancels by aborting the `fetch` with an `AbortController` (`frontend/src/app/core/services/sse-stream.service.ts`). Test: `workbench.behavior.spec.ts`, "cancels mid-run: aborts the fetch, shows the cancelled state and re-enables controls".
- On client disconnect, error or SSE timeout, the controller sets a cancel flag and calls `Future.cancel(true)` on the virtual thread (`PipelineExecutionController.startStream`, `cancelTask`), which interrupts the Ollama stream (`OllamaClient.generateStreaming` checks `Thread.currentThread().isInterrupted()`). Test: `OllamaClientTest.streamingInterrumpidoAbortaLimpio`.
- The executor checks cancellation before and after each step and returns a `CANCELLED` result (`AgentPipelineExecutor.isCancelled`). Test: `AgentPipelineExecutorTest.respetaCancelacionEntrePasos`.
- A cancelled run is still persisted: the interrupt flag is cleared (`Thread.interrupted()`) before `RunHistoryService.save` (`PipelineExecutionController.startStream`).
- Rationale: [ADR 0003](../adr/0003-sse-streaming-with-cancellation.md).

## Persistence and durability

- Store: H2 file database `jdbc:h2:file:./data/agentes-ia;AUTO_SERVER=TRUE`, schema managed by Flyway migrations (`backend/src/main/resources/db/migration`); Hibernate only validates it (`spring.jpa.hibernate.ddl-auto=validate`). Rationale: [ADR 0004](../adr/0004-embedded-h2-run-history.md), [ADR 0015](../adr/0015-flyway-migrations.md).
- Local run: the file lives under `data/` relative to the working directory; `/data/` and `/backend/data/` are git-ignored (`.gitignore`).
- Docker: the backend's working directory is `/app` (`backend/Dockerfile`), so the file lands in `/app/data`, mounted on the named volume `orkestra_data` (`docker-compose.yml`). It survives `docker compose down` and is removed by `docker compose down -v`.
- A run is saved once, at the end, in one transaction (`RunHistoryService.save` is `@Transactional`). A run interrupted by a backend crash mid-stream is not saved.
  > Inferred from `PipelineExecutionController.startStream`: `save` runs only after `pipelineExecutor.execute` returns.
- Tests use an in-memory database (`application-test.properties`: `jdbc:h2:mem:agentes-ia-test`).

## Accessibility

Source of the requirement: `odd/tasks/redesign-instrument-console.md` S1 ("… a single live region, and WCAG AA") and S5 (contrast fixes); for the Observatorio, `odd/tasks/observatorio.md` S6 and S8 (every text color at least 4.5:1 and every mark or control boundary at least 3:1 on `#16171D` and `#0D0D11`). The app is dark only ([ADR 0012](../adr/0012-dark-only.md)), so there is one palette to measure.

| Requirement | Evidence |
|---|---|
| WCAG AA contrast (dark palette) | Ratios as written in `frontend/src/styles.css` next to each token: `--text-muted-dark` #8b929e 5.71:1 on the panel and 5.24:1 on the elevated surface; `--control-border-dark` #6b7280 3.70:1 on the panel and 4.01:1 on the base. `odd/tasks/observatorio.md` L8 records that every pair of the palette was measured with 0 failures; older ratios: `odd/tasks/redesign-instrument-console.md` L4 (`.danger-btn` 6.42:1 dark). Not checked automatically by a test. > Inferred: no ratio is recorded for the Workbench and Observatorio columns built after L8 (L18, L22); they use the same tokens (`--text-secondary`, `--model-1..3`, `--status-*`), so they are not re-measured. |
| Status never by color alone | ✓ Completed, ✕ Error, □ Cancelled with the word (`status-mark.ts`); in the Observatory each model also has a distinct shape (`○ □ △ ◇ ⬡`, 5 slots), a failed step is ✕, a cancelled step is a hollow □ (`observatory-race.html`), and a completion rate under 80% carries ✕ next to the red. `@media (forced-colors: active)` provides system-color fallbacks for progress bars and controls. |
| Observatorio: keyboard navigation in the rows | One tab stop per stage (roving `tabindex` on the points, the first point of the first row by default); ←/→/Home/End move among the points of a row (ordered by duration), ↑/↓ jump to the closest point by duration in the neighbouring row of the same stage; Enter or Space pins the tooltip and Escape closes it (from inside the tooltip it returns focus to the point); focus shows an amber ring and opens the tooltip (`ObservatoryChart.onKeydown`, `onEscape`). The group of each stage names the keys (`ObservatoryStage.groupLabel`). Tests `workbench.observatory.spec.ts`, `keyboard` and `tooltip`: "keeps one tab stop per stage (roving tabindex)…", "moves with Left/Right/Home/End among the points of a row…", "jumps between rows with Up/Down…", "ignores other keys", "names the group of each stage with the keys that move around it", "Enter pins it (aria-pressed)… Escape closes it". |
| Observatorio: text equivalent of the chart | The folded "Ver datos" (a real `<details>`, closed by default) holds one captioned table per stage (model, n, median, quartiles, range, completion) and the "Bitácora" table, whose rows link to `/historial/:id`. Every point has an `aria-label` (model, stage, date, duration, status and run), every track a group label (model, stage, count and median or n<3) and every trend line a `role="img"` label. Tests: "has one table per stage with model, n, median, quartiles, range and completion, units in the header", "lists the 7 latest observations in the Bitácora as links to their run, with a caption and the count", "names each point with model, stage, date, duration, status and run", "names each track with model, stage, count and median (or n<3)". |
| Title and focus on navigation | Each route sets a document title and has one `h1`; the Workbench and Observatorio `h1` use `.sr-only` (clipped even when focused, so the Workbench title never flashes), while History and run detail keep a visible `h1`. After the first load, focus moves to the new page's heading, and the skip link targets it (`App.mainHeadingId`). Tests: `workbench.observatory.spec.ts` "renders with its title, an h1 for assistive technology only (.sr-only) and the skip link on it", "moves focus to the heading on in-app navigation, not on the first load"; `workbench.dark-only.spec.ts` "is an h1 with sr-only, the skip link target, and stays clipped when focused"; the group "other pages keep a visible h1" (`/historial`, `/historial/:id`). |
| Keyboard: run with Ctrl/Cmd+Enter | `PromptBar.onTextareaKeydown` (`prompt-bar.ts`), `aria-keyshortcuts="Control+Enter Meta+Enter"` (`prompt-bar.html`); tests `workbench.column.spec.ts` "runs with Ctrl+Enter or Cmd+Enter only when the prompt is not blank, and with the prompt as typed", `workbench.declutter.spec.ts` |
| Keyboard: visible focus | `:focus-visible` rule in `frontend/src/styles.css` |
| Keyboard: history rows and scroll region | `workbench.history.spec.ts`: "puts the table in a labelled, focusable scroll region…", row-header button as the keyboard path |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` in `frontend/src/styles.css` shortens animations and transitions to 0.01 ms. No test. |
| One live region, resolvable ARIA references | `workbench.structure.spec.ts`: "keeps ids unique, every id reference resolvable and exactly one live region across states"; on the Observatorio, "has exactly one live region (the app's), also with the tooltip open" |
| Semantic history table | `workbench.history.spec.ts`: "renders the saved runs as a captioned table…" |

## Supported runtimes

| Component | Version | Source |
|---|---|---|
| Java | 21 | `backend/pom.xml` `java.version`; `backend/Dockerfile` `eclipse-temurin:21-jre-alpine`; CI `java-version: '21'` |
| Spring Boot | 3.3.5 | `backend/pom.xml` parent |
| Maven (Docker build) | 3.9.9 | `backend/Dockerfile` `maven:3.9.9-eclipse-temurin-21-alpine` |
| Node | 22 | `frontend/Dockerfile` `node:22-alpine`; CI `node-version: '22'` |
| pnpm | 12.31.0 | `frontend/package.json` `packageManager` |
| Angular | ^22.3.0 | `frontend/package.json` |
| nginx (Docker) | 1.27 | `frontend/Dockerfile` `nginx:1.27-alpine` |
| LLM models | Any model pulled in the local Ollama, listed via `/api/tags`; default `llama3.2:3b` (`OLLAMA_MODEL`) | `OllamaClient.listModels`, `CatalogController.listModels`, `application.properties` |
| Browsers | TBD (owner: TBD) | no `browserslist` or support policy in the repository |

## Testing and CI

- Backend: JUnit 5 unit tests and Spring Boot MockMvc / H2 integration tests in `backend/src/test/java` (`mvn -f backend/pom.xml test`).
- Frontend: Vitest unit and behavior tests in `frontend/src/app/**/*.spec.ts` (`pnpm --dir frontend test --watch=false`), with an SSE stub server in `frontend/src/testing/sse-server-stub.ts`.
- CI (`.github/workflows/ci.yml`) runs on every push and pull request: backend `mvn -B test` on JDK 21; frontend `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm audit --prod`, `pnpm test --watch=false`, `pnpm build` on Node 22; a `docker` job runs `docker compose build`. Dependabot (`.github/dependabot.yml`) opens weekly update PRs. Each job times out after 20 minutes; concurrent runs on the same ref are cancelled.
- No coverage threshold, Prettier check or end-to-end test against a real Ollama exists in CI.

## Open questions

- Should the H2 console stay enabled by default, given no password and port 8080 is published by Docker Compose? (owner: TBD)
- Retention: should old runs be pruned or deletable? (owner: TBD)
- Backups of the `orkestra_data` volume: needed? (owner: TBD)
- Latency or availability targets, if any. (owner: TBD)
- Limit on concurrent streams per backend? (owner: TBD)
- Supported browsers. (owner: TBD)
