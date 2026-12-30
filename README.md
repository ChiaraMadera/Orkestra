<div align="right">
  <strong>English</strong> | <a href="README.es.md">Español</a>
</div>

# <img src="frontend/public/favicon.svg" alt="Orkestra" width="34" height="34" align="absmiddle" /> Orkestra

[![CI](https://github.com/ChiaraMadera/Orkestra/actions/workflows/ci.yml/badge.svg)](https://github.com/ChiaraMadera/Orkestra/actions/workflows/ci.yml)
[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot 3.3](https://img.shields.io/badge/Spring%20Boot-3.3.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Ollama](https://img.shields.io/badge/Ollama-Local%20LLM-111111?style=flat-square)](https://ollama.com/)
[![License: MIT](https://img.shields.io/badge/License-MIT-D8C27A?style=flat-square)](LICENSE)

Architecture docs: [docs/README.md](docs/README.md) (14 architecture decision records)

**Orkestra** is a local-first **multi-agent pipeline workbench** powered by [Ollama](https://ollama.com/), **Java 21**, **Spring Boot 3.3**, and **Angular 22**. It chains specialized agents into three pipelines (code → tests → review, bug diagnosis → fix → regression test, and user stories → Gherkin), streams every stage live over **Server-Sent Events (SSE)** with real mid-stream cancellation, and persists execution history and per-step latency metrics in **H2 / JPA**.

![Orkestra Workbench](docs/screenshots/workbench.png)

<details>
<summary>More screenshots: Run History &amp; Model Observatory</summary>

#### Run History (`/historial`)
![Orkestra Run History](docs/screenshots/history.png)

#### Model Observatory (`/observatorio`)
![Orkestra Model Observatory](docs/screenshots/observatory.png)

</details>

---

## Key Engineering Highlights

- **Hexagonal Architecture (Ports & Adapters):** The entire agent, prompt, pipeline, and LLM client core is framework-free Java 21. The same domain powers the Spring Boot REST/SSE API and a text console without duplicating business logic.
- **Typed Multi-Agent Orchestration:** 8 agents and 3 linear pipelines — *Code → Tests → Review* (`code-dev-pipeline`), *Diagnose → Fix → Regression test* (`bugfix-pipeline`), and *Stories → Criteria → Gherkin* (`user-stories-pipeline`) — built on Java 21 `sealed interface` events (`PipelineEvent`) and immutable `record` contracts. Each step can read the original input and every previous output (`PipelineContext`).
- **Real-Time SSE Streaming & Cooperative Cancellation:** Requests execute on Java 21 **Virtual Threads** (`Executors.newVirtualThreadPerTaskExecutor()`). Clicking **Cancel** in Angular aborts the `fetch` stream, triggering `Future.cancel(true)` on the backend to immediately interrupt the Ollama HTTP stream. A keep-alive SSE comment every `app.sse.heartbeat-seconds` (default 15) detects clients that vanish while a step is blocked.
- **Persisted Run History & Metrics:** Every pipeline and single-agent run is stored via Spring Data JPA + H2 with per-step outputs, status, model, and execution duration (`ms`).
- **Four pages, one unified Patchbay UI (Angular 22):** All four routes share a centered `1040px` dark-only instrument bench (`#131513` slate-carbon chassis, `#1C1F1B` decks, `#101210` recessed wells, pale brass `#D8C27A` accent, and 3 distinct stage colors `#6EA8E6` / `#A98BDB` / `#55BFC2`). The **Workbench** (`/`) pairs a two-column Command Deck (`Pipeline | Agent`, model & target selectors, **Run · Ctrl+Enter** or **Cancel**, and idle examples) with per-stage live disclosure modules and top-right **Copy** controls. **History** (`/historial`) lists saved runs grouped by pipeline or agent with 3-color stage bars and totals in seconds, and `/historial/:id` opens the full run replay. The top bar is navigation-only (`Workbench`, `History`, `Observatory`). Built with Standalone Components, Zoneless Signals, modern web primitives (`popover="hint"`, CSS Anchor Positioning, `field-sizing: content`, Container Queries, View Transitions), and WCAG AA contrast.
- **Observatory (`/observatorio`):** Compares local models per stage inside anodized test-bench modules. Per stage, the verdict `"Best: …"` (only models with `n ≥ 3` and `≥ 80%` completion compete; lowest median wins, never an invented score) sits above one race row per model (5 distinct hues & SVG shapes `○ □ △ ◇ ⬡`, median bar, per-run points with `popover="hint"` tooltips, trend sparkline, and completion rate). Exact tables and the run log fold under **View data** as the accessible text equivalent. Computed in the browser from `GET /api/runs`.

---

## Quick Start

### Prerequisites
- [Ollama](https://ollama.com/) running locally with at least one model pulled (e.g. `ollama pull llama3.2:3b`).

### Option A — Docker Compose (Recommended)

```bash
docker compose up --build
```

- **Web Workbench (Angular + Nginx SSE proxy):** `http://localhost:4200`
- **REST & SSE API (Spring Boot):** `http://localhost:8080`

> Override `OLLAMA_URL`, `OLLAMA_MODEL`, or `OLLAMA_TIMEOUT_SECONDS` via environment variables if Ollama runs on another host or you want a different default model.

### Option B — Local Development

Requires **JDK 21**, **Maven 3.9+**, **Node 22+**, and **pnpm**.

```bash
# Terminal 1 — Start Spring Boot API (:8080)
mvn -f backend/pom.xml spring-boot:run

# Terminal 2 — Start Angular dev server (:4200 with proxy to :8080)
pnpm --dir frontend install
pnpm --dir frontend start
```

Open `http://localhost:4200`: the **Workbench** is where you write. Choose a pipeline, pick one of its examples (or write your own input), and press **Run** (`Ctrl/Cmd+Enter`). Each stage streams live into its module and the run is saved; browse past executions in **History** and compare local models in **Observatory** from the top bar.

> **The text console** is the second adapter over the same Java core: it runs single agents (no pipelines or history). The web UI is the only graphical interface.
> ```bash
> mvn -f backend/pom.xml exec:java
> ```

---

## Architecture

```text
           ┌───────────────────────┐   ┌──────────────┐
           │  Angular 22 Frontend  │   │   Console    │
           │ (Standalone + Signals)│   │    (text)    │
           └──────────┬────────────┘   └──────┬───────┘
                      │ HTTP REST + SSE       │
                      ▼                       │
           ┌───────────────────────┐          │
           │ Spring Boot 3.3.5 API │          │
           │ Controllers + H2/JPA  │          │
           └──────────┬────────────┘          │
                      └───────────────────────┤
                                              │
                                              ▼
                     ┌────────────────────────────────────────┐
                     │          Pure Java 21 Domain           │
                     │  PipelineRegistry · AgentPipelineExec  │
                     │  AgentRegistry    · PromptAgent        │
                     └────────────────────┬───────────────────┘
                                          │ LlmClient (port)
                                          ▼
                                    OllamaClient ──► Ollama (/api/generate · /api/tags)
```

### Monorepo Structure

```text
.
├── backend/
│   ├── Dockerfile            # Multi-stage Maven + Temurin 21 JRE (non-root)
│   ├── pom.xml               # Java 21 + Spring Boot 3.3.5 + JUnit 5
│   └── src/
│       ├── main/java/org/example/
│       │   ├── agents/       # IAgent, AgentDefinition, AgentRegistry, PromptAgent
│       │   ├── pipeline/     # AgentPipelineExecutor, PipelineEvent (sealed), PipelineRegistry
│       │   ├── prompts/      # System prompts: desarrollo, bugfix, historias, texto
│       │   ├── client/       # LlmClient (port), OllamaClient (streaming, retries, /api/tags)
│       │   ├── config/       # Strict config validation + 12-Factor env overrides
│       │   ├── api/          # Spring Boot adapter: REST, SSE, CORS, JPA/H2
│       │   └── ui/           # Text console adapter
│       └── test/             # Unit & Spring Boot MockMvc/H2 integration tests
├── frontend/
│   ├── Dockerfile            # Multi-stage Node 22 + pnpm + Nginx
│   ├── nginx.conf            # /api/ proxy (unbuffered SSE), security headers, gzip
│   └── src/app/
│       ├── pages/            # workbench, history, run-detail, observatory
│       ├── components/       # topbar (navigation), prompt-bar, run-column, stage-section (Workbench column), history-panel, pipeline-stage + output-panel (run detail), observatory-* (Observatorio column)…
│       ├── core/models/      # TypeScript contracts mirroring backend ApiDtos
│       ├── core/services/    # ApiService, SseStreamService (Fetch + AbortController)
│       ├── core/state/       # WorkbenchStore, RunStore, CatalogStore, HistoryStore (read-only signals + explicit transitions)
│       ├── core/utils/       # latency (medians, scale), stage-row, observatory (best model per stage, trend), presets, formatters…
│       └── app.*             # Root shell wiring the components
└── docker-compose.yml
```

---

## REST & SSE API

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/api/agents` | Lists registered agents (`code-generator`, `text-translator`, `test-generator`, `code-reviewer`, `bug-diagnoser`, `bug-fixer`, `story-writer`, `gherkin-writer`) |
| `GET` | `/api/pipelines` | Lists available multi-agent pipelines and their ordered steps (`code-dev-pipeline`: code → tests → review; `bugfix-pipeline`: diagnosis → fix → regression test; `user-stories-pipeline`: stories with acceptance criteria → Gherkin) |
| `GET` | `/api/models` | Returns the configured default model and local Ollama models discovered via `/api/tags` |
| `POST` | `/api/pipelines/{id}/stream` | Runs a chained pipeline streaming named SSE events (`step_started`, `step_chunk`, `step_completed`, `pipeline_completed`, `run_saved`) |
| `POST` | `/api/agents/{id}/stream` | Runs a single agent via SSE reusing the same pipeline engine and persistence |
| `GET` | `/api/runs` | Returns persisted execution history ordered by newest first, including a per-step breakdown (`steps`: `stepIndex`, `stepId`, `agentId`, `displayName`, `status`, `durationMs`) without outputs. Optional `limit` query parameter (default 500, range 1..1000; otherwise HTTP 400) |
| `GET` | `/api/runs/{id}` | Returns full run details including per-step outputs, status, and duration metrics |

---

## Technical Challenges & Solutions

- **Mid-stream SSE cancellation without corrupting JPA persistence:** Simply toggling an `AtomicBoolean` on client disconnect only stopped execution *between* pipeline stages, leaving active Ollama HTTP streams running. Capturing the Virtual Thread's `Future<?>` and calling `future.cancel(true)` on `SseEmitter` timeout/error/disconnect aborts `OllamaClient` immediately, while clearing the thread interrupt flag (`Thread.interrupted()`) right before `runHistoryService.save(result)` ensures the `CANCELLED` run persists cleanly to H2.
- **Unbuffered SSE through Docker Nginx:** Default Nginx reverse-proxy buffering holds SSE chunks until the buffer fills, breaking token-by-token streaming. Configuring `proxy_buffering off`, `proxy_http_version 1.1`, and `proxy_set_header Connection ""` in `frontend/nginx.conf` preserves real-time delivery in containers.
- **Per-step history without N+1 queries:** `GET /api/runs` returns a per-step breakdown for every run in exactly 2 SELECTs: the runs, plus one parameter-free join over all steps without LOB columns, grouped in memory. With `limit` (default cap 500) the join is bounded by `createdAt >= ?`: one constant bind. This avoids both N+1 detail fetches and an `IN` clause that grows with history size.
- **Honest median waterfall:** the frontend computes each stage's median only from previous `COMPLETED` steps of the same pipeline, matched by step and agent; stages with no samples show no ghost bar instead of an invented number.
- **Container-to-host Ollama connectivity:** `Config.load()` was extended with optional 12-Factor environment overrides (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`) paired with `host.docker.internal:host-gateway` in `docker-compose.yml`, keeping local development and deterministic unit tests untouched.

---

## Testing

```bash
# Backend — 74 JUnit 5 unit + Spring Boot MockMvc/H2 integration tests
mvn -f backend/pom.xml test

# Frontend — 322 Vitest unit + behavior tests (streaming, cancel, navigation, history, Observatory, errors), then production build
pnpm --dir frontend test --watch=false
pnpm --dir frontend build
```

GitHub Actions (`.github/workflows/ci.yml`) runs the backend tests, the frontend lint, dependency audit, tests and build, and a Docker image build on every push and pull request.

End-to-end smoke tests (Playwright, in `e2e/`) run against the real docker compose stack with a fake Ollama, so they need no GPU or model download; the CI `e2e` job runs them on every push and pull request. See [`e2e/README.md`](e2e/README.md) to run them locally.

---

## Origin & Evolution

This project started in the **AI Agents Workshop** (*Taller de Agentes de IA*) taught by **Emilio Mayer** at **Universidad Provincial de Córdoba (UPC)**, based on the [workshop starter repository](https://github.com/EmilioM1983/taller-aplicaciones-con-ia).

Beyond the initial workshop base, it was independently evolved into **Orkestra**:
1. Decoupled domain architecture (`AgentRegistry`, `PromptAgent`, `LlmClient`), real streaming, retries, cancellation, and automated unit tests.
2. Pure-Java multi-agent pipeline engine (`org.example.pipeline`) with specialized JUnit 5 test generation and code review agents.
3. Fullstack migration: Spring Boot 3.3.5 REST & SSE API with Java 21 Virtual Threads and H2/JPA execution history.
4. Angular 22 web workbench, monorepo layout (`backend/` + `frontend/`) and Docker Compose packaging.
5. Safety net: CI for both sides, frontend behavior tests, and the UI split into standalone components.
6. Instrument console redesign: latency waterfall, grouped history with per-stage breakdown, and contrast fixes.
7. Bug fix and user stories pipelines, with examples per pipeline and readable text output.
8. Pages with one job each, a navigation-only top bar, a muted semantic color palette and the Observatorio.
9. A reading column for the Workbench and the Observatorio, and a dark-only app.
10. Unified `1040px` Patchbay UI redesign (warm slate-carbon + pale brass `#D8C27A`, 3 shared stage colors, 5-model Observatory glyphs, modern web primitives) and full English localization ([ADR 0014](docs/adr/0014-patchbay-ui-and-english-localization.md)).

It started as a Swing desktop app in the UPC workshop; the web UI replaced it and the Swing window was later removed from the code (see [ADR 0013](docs/adr/0013-remove-the-swing-window.md)). The same hexagonal core now powers the web UI and the text console.

---

## License

MIT — see [LICENSE](LICENSE).
