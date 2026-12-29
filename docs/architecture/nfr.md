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
  - frontend/src/app/components/composer/composer.ts
  - frontend/src/app/components/observatory-chart/**
  - frontend/src/app/components/observatory-log/**
  - frontend/src/app/app.ts
  - frontend/src/app/app.html
  - frontend/src/app/app.routes.ts
  - frontend/src/app/workbench.observatory.spec.ts
  - docker-compose.yml
  - .github/workflows/ci.yml
  - odd/tasks/redesign-instrument-console.md
  - odd/tasks/observatorio.md
verified: e7a13ae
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
| CI job timeout | 20 min per job (backend, frontend) | `.github/workflows/ci.yml` `timeout-minutes: 20` |

## Local-first and privacy

- **Backend outbound calls go only to Ollama.** `OllamaClient` is the only HTTP client in `backend/src/main/java` and it calls `ollama.url` (`/api/generate`) and the `/api/tags` path resolved against it (`OllamaClient.buildRequest`, `OllamaClient.listModels`). Defaults: `http://localhost:11434/api/generate` (`application.properties`), `http://host.docker.internal:11434/api/generate` in Docker (`docker-compose.yml`).
- **The browser makes no third-party calls.** IBM Plex Sans (400, 500, 600, 700) and JetBrains Mono (400, 500) come from the `@fontsource/ibm-plex-sans` and `@fontsource/jetbrains-mono` packages (`frontend/package.json`), imported through the `styles` array in `frontend/angular.json`; the build emits the `.woff2` files with hashed names and serves them from the app's own origin. `frontend/src/index.html` loads no external stylesheet.
- **Prompts and outputs are stored in plain text** in the local H2 file (`PipelineRunEntity.originalInput`, `StepRunEntity.output`).
- **No authentication.** Any client that reaches port 8080 can read every run (`RunController`). CORS restricts browser origins to `app.cors.allowed-origins` (`WebCorsConfig`), which is not an access control for non-browser clients.
- **H2 web console is enabled** in the default profile with user `sa` and an empty password (`application.properties`: `spring.h2.console.enabled=true`, `spring.datasource.password=`); tests disable it (`application-test.properties`).
  > Inferred: it is served at Spring Boot's default path `/h2-console` on port 8080, which `docker-compose.yml` publishes.

## Cancellation and timeouts

- The browser cancels by aborting the `fetch` with an `AbortController` (`frontend/src/app/core/services/sse-stream.service.ts`). Test: `workbench.behavior.spec.ts`, "cancels mid-run: aborts the fetch, shows the cancelled state and re-enables controls".
- On client disconnect, error or SSE timeout, the controller sets a cancel flag and calls `Future.cancel(true)` on the virtual thread (`PipelineExecutionController.startStream`, `cancelTask`), which interrupts the Ollama stream (`OllamaClient.generateStreaming` checks `Thread.currentThread().isInterrupted()`). Test: `OllamaClientTest.streamingInterrumpidoAbortaLimpio`.
- The executor checks cancellation before and after each step and returns a `CANCELLED` result (`AgentPipelineExecutor.isCancelled`). Test: `AgentPipelineExecutorTest.respetaCancelacionEntrePasos`.
- A cancelled run is still persisted: the interrupt flag is cleared (`Thread.interrupted()`) before `RunHistoryService.save` (`PipelineExecutionController.startStream`).
- Rationale: [ADR 0003](../adr/0003-sse-streaming-with-cancellation.md).

## Persistence and durability

- Store: H2 file database `jdbc:h2:file:./data/agentes-ia;AUTO_SERVER=TRUE`, schema managed by `spring.jpa.hibernate.ddl-auto=update` (`application.properties`). There are no migration scripts. Rationale: [ADR 0004](../adr/0004-embedded-h2-run-history.md).
- Local run: the file lives under `data/` relative to the working directory; `/data/` and `/backend/data/` are git-ignored (`.gitignore`).
- Docker: the backend's working directory is `/app` (`backend/Dockerfile`), so the file lands in `/app/data`, mounted on the named volume `orkestra_data` (`docker-compose.yml`). It survives `docker compose down` and is removed by `docker compose down -v`.
- A run is saved once, at the end, in one transaction (`RunHistoryService.save` is `@Transactional`). A run interrupted by a backend crash mid-stream is not saved.
  > Inferred from `PipelineExecutionController.startStream`: `save` runs only after `pipelineExecutor.execute` returns.
- Tests use an in-memory database (`application-test.properties`: `jdbc:h2:mem:agentes-ia-test`).

## Accessibility

Source of the requirement: `odd/tasks/redesign-instrument-console.md` S1 ("… a single live region, and WCAG AA") and S5 (contrast fixes); for the Observatorio, `odd/tasks/observatorio.md` S6 and S8 (every text color at least 4.5:1 and every mark or control boundary at least 3:1 on `#16171D` and `#0D0D11`).

| Requirement | Evidence |
|---|---|
| WCAG AA contrast | Measured ratios as written in `frontend/src/styles.css` (comments next to each token) and `odd/tasks/observatorio.md` L8, where every pair of the new palette was measured with 0 failures. Dark: `--text-muted-dark` #8b929e 5.71:1 on the panel and 5.24:1 on the elevated surface; `--control-border-dark` #6b7280 3.70:1 on the panel and 4.01:1 on the base. Light: `--text-muted-light` #636a77 4.99:1 on the canvas; `--accent-light` #9c5a0b 4.96:1 on the canvas; `--control-border-light` #737985 3.73:1 on the chrome at worst (L8); green #1a7433 4.99–5.85, red #b3362e 5.14–6.03, model hues at least 4.86; the green ramp of the history bars 3.23–7.97. Older ratios: `odd/tasks/redesign-instrument-console.md` L4 (`.danger-btn` 6.42:1 dark). Not checked automatically by a test. |
| Status never by color alone | ✓ Completado, ✕ Error, □ Cancelado with the word (`status-mark.ts`); on the chart, the model is also told by the shape ○ □ △, an error is a ✕ and a cancelled step a hollow □ (`observatory-chart.html`). Test `workbench.observatory.spec.ts`: "draws one mark per observation, with the shape of its model, ✕ for failed and a hollow □ for cancelled". |
| Observatorio: keyboard navigation in the chart | One tab stop per band (roving `tabindex`, on the newest mark by default); ←/→/Home/End move inside a band; ↑/↓ jump to the closest observation in time of the neighbouring band; focus shows an amber ring and selects the mark (`ObservatoryChart.onKeydown`). Tests `workbench.observatory.spec.ts`, `keyboard`: "keeps one tab stop per band…", "moves with Left/Right/Home/End…", "jumps between bands with Up/Down…", "ignores other keys". |
| Observatorio: text equivalent of the chart | The "Bitácora" table (caption: "Equivalente en texto de la carta…") lists the latest observations, each row linking to `/historial/:id`; every mark has an `aria-label` with model, stage, duration, status and run, and every median tick a `<title>`. Tests: "lists the 7 latest observations as links to their run, with a caption and the count", "names each mark with model, stage, duration, status and run". |
| Title and focus on navigation | Each route sets a document title and has one `h1`; after the first load, focus moves to the new page's heading, and the skip link targets it (`App.mainHeadingId`). Tests: "renders with its title, a visually hidden h1 and the skip link on it", "moves focus to the heading on in-app navigation, not on the first load". |
| Keyboard: run with Ctrl/Cmd+Enter | `Composer.onTextareaKeydown` (`composer.ts`), `aria-keyshortcuts="Control+Enter Meta+Enter"` (`composer.html`); tests `workbench.structure.spec.ts` (`pressEnter('ctrlKey')`), `workbench.declutter.spec.ts` |
| Keyboard: visible focus | `:focus-visible` rule in `frontend/src/styles.css` |
| Keyboard: history rows and scroll region | `workbench.history.spec.ts`: "puts the table in a labelled, focusable scroll region…", row-header button as the keyboard path |
| Reduced motion | `@media (prefers-reduced-motion: reduce)` in `frontend/src/styles.css` shortens animations and transitions to 0.01 ms. No test. |
| One live region, resolvable ARIA references | `workbench.structure.spec.ts`: "keeps ids unique, every id reference resolvable and exactly one live region across states"; on the Observatorio, "has exactly one live region (the app's) and a labelled heading for each area" |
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
- CI (`.github/workflows/ci.yml`) runs on every push and pull request: backend `mvn -B test` on JDK 21; frontend `pnpm install --frozen-lockfile`, `pnpm test --watch=false`, `pnpm build` on Node 22. Each job times out after 20 minutes; concurrent runs on the same ref are cancelled.
- No coverage threshold, linter step or end-to-end test against a real Ollama exists in CI.

## Open questions

- Should the H2 console stay enabled by default, given no password and port 8080 is published by Docker Compose? (owner: TBD)
- Retention: should old runs be pruned or deletable? (owner: TBD)
- Backups of the `orkestra_data` volume: needed? (owner: TBD)
- Latency or availability targets, if any. (owner: TBD)
- Limit on concurrent streams per backend? (owner: TBD)
- Supported browsers. (owner: TBD)
