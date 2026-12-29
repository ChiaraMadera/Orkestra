<div align="right">
  <strong>English</strong> | <a href="README.es.md">Español</a>
</div>

# Orkestra

[![CI](https://github.com/ChiaraMadera/agentes-ia/actions/workflows/ci.yml/badge.svg)](https://github.com/ChiaraMadera/agentes-ia/actions/workflows/ci.yml)
[![Java 21](https://img.shields.io/badge/Java-21-ED8B00?style=flat-square&logo=openjdk&logoColor=white)](https://openjdk.org/projects/jdk/21/)
[![Spring Boot 3.3](https://img.shields.io/badge/Spring%20Boot-3.3.5-6DB33F?style=flat-square&logo=springboot&logoColor=white)](https://spring.io/projects/spring-boot)
[![Angular 22](https://img.shields.io/badge/Angular-22-DD0031?style=flat-square&logo=angular&logoColor=white)](https://angular.dev/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose-2496ED?style=flat-square&logo=docker&logoColor=white)](https://docs.docker.com/compose/)
[![Ollama](https://img.shields.io/badge/Ollama-Local%20LLM-111111?style=flat-square)](https://ollama.com/)

Architecture docs: [docs/README.md](docs/README.md) (10 architecture decision records)

**Orkestra** is a local-first **multi-agent pipeline workbench** powered by [Ollama](https://ollama.com/), **Java 21**, **Spring Boot 3.3**, and **Angular 22**. It chains specialized agents into three pipelines (code → tests → review, bug diagnosis → fix → regression test, and user stories → Gherkin), streams every stage live over **Server-Sent Events (SSE)** with real mid-stream cancellation, and persists execution history and per-step latency metrics in **H2 / JPA**.

![Orkestra Workbench: navigation bar with Workbench, Historial and Observatorio, the Especificación column with mode switch, model, pipeline, prompt and examples, and the per-stage latency waterfall with the dashed median of previous runs](docs/orkestra-demo.png)

![Orkestra Observatorio with sample data: Instrumentos panel listing three models with n, median and completion rate, one band per pipeline stage with a mark per observation, the Lectura panel with the best model per stage, and the Bitácora table of the latest observations](docs/orkestra-observatorio.png)

---

## Key Engineering Highlights

- **Hexagonal Architecture (Ports & Adapters):** The entire agent, prompt, pipeline, and LLM client core is framework-free Java 21. The same domain powers the Spring Boot REST/SSE API, a Swing desktop UI, and a CLI mode without duplicating business logic.
- **Typed Multi-Agent Orchestration:** 8 agents and 3 linear pipelines, *Código → Tests → Review* (`code-dev-pipeline`), *Diagnóstico → Corrección → Test de regresión* (`bugfix-pipeline`) and *Historias → Criterios → Gherkin* (`user-stories-pipeline`), built on Java 21 `sealed interface` events (`PipelineEvent`) and immutable `record` contracts. Each step can read the original input and every previous output (`PipelineContext`).
- **Real-Time SSE Streaming & Cooperative Cancellation:** Requests execute on Java 21 **Virtual Threads** (`Executors.newVirtualThreadPerTaskExecutor()`). Clicking **Cancel** in Angular aborts the `fetch` stream, triggering `Future.cancel(true)` on the backend to immediately interrupt the Ollama HTTP stream.
- **Persisted Run History & Metrics:** Every pipeline and single-agent run is stored via Spring Data JPA + H2 with per-step outputs, status, model, and execution duration (`ms`).
- **Four pages, one job each (Angular 22):** the **Workbench** (`/`) is the only place where the prompt is written: a specification column (mode, model, pipeline or agent, prompt, examples), a per-stage latency waterfall against the median of previous runs with an "ahora" marker, and an output panel shown only when relevant. **Historial** (`/historial`) lists saved runs grouped by pipeline or agent with stacked stage bars and totals in seconds, and `/historial/:id` opens one run. The top bar is navigation only. Standalone components, Signals with a read-only `WorkbenchStore` provided once so the workbench survives navigation, Zoneless change detection, dark-mode first (FOUC-free `<meta name="color-scheme">` + `light-dark()`), and WCAG AA contrast.
- **Observatorio (`/observatorio`):** which model performs best per stage. Every saved step is an observation, every model an instrument, every stage a band: marks on a shared time axis, a median tick per model, a "Mejor" rule (n ≥ 3 and ≥ 80 % completed, lowest median, never an invented score) and a table equivalent of the chart with keyboard navigation between marks. Computed in the browser from `GET /api/runs`; muted semantic colors, status never by color alone.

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

Open `http://localhost:4200`: the **Workbench** is where you write. Choose a pipeline, pick one of its examples (or write your own input), and press **Ejecutar** (Ctrl/Cmd+Enter). Each stage streams live into the waterfall and the run is saved; browse it in **Historial** and compare models in **Observatorio** from the top bar.

To see the Observatorio with sample data instead of your real history, start the backend with the dev-only `seed` profile (60 sample runs in a separate H2 file, `./data/orkestra-seed`; the default profile and the Docker image never seed):

```bash
mvn -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=seed
```

> **Legacy desktop & CLI adapters** run single agents on the same Java core (no pipelines or console features):
> ```bash
> mvn -f backend/pom.xml exec:java
> mvn -f backend/pom.xml exec:java -Dexec.args="--console"
> ```

---

## Architecture

```text
           ┌───────────────────────┐   ┌──────────────┐   ┌──────────────┐
           │  Angular 22 Frontend  │   │   AgentUI    │   │   Console    │
           │ (Standalone + Signals)│   │   (Swing)    │   │  (--console) │
           └──────────┬────────────┘   └──────┬───────┘   └──────┬───────┘
                      │ HTTP REST + SSE       │                  │
                      ▼                       │                  │
           ┌───────────────────────┐          │                  │
           │ Spring Boot 3.3.5 API │          │                  │
           │ Controllers + H2/JPA  │          │                  │
           └──────────┬────────────┘          │                  │
                      └───────────────────────┴──────────────────┘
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
│       │   ├── api/          # Spring Boot adapter: REST, SSE, CORS, JPA/H2, dev seed (profile `seed`)
│       │   └── ui/           # Swing desktop & CLI adapters
│       └── test/             # Unit & Spring Boot MockMvc/H2 integration tests
├── frontend/
│   ├── Dockerfile            # Multi-stage Node 22 + pnpm + Nginx
│   ├── nginx.conf            # /api/ proxy with proxy_buffering off for live SSE
│   └── src/app/
│       ├── pages/            # workbench, history, run-detail, observatory
│       ├── components/       # topbar (navigation), composer, pipeline-stage (waterfall), history-panel, observatory-*…
│       ├── core/models/      # TypeScript contracts mirroring backend ApiDtos
│       ├── core/services/    # ApiService, SseStreamService (Fetch + AbortController), ThemeService
│       ├── core/state/       # WorkbenchStore (read-only signals + explicit transitions)
│       ├── core/utils/       # latency (medians, scale), observatory (best model per stage), presets, formatters…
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
| `GET` | `/api/runs` | Returns persisted execution history ordered by newest first, including a per-step breakdown (`steps`: `stepIndex`, `stepId`, `agentId`, `displayName`, `status`, `durationMs`) without outputs |
| `GET` | `/api/runs/{id}` | Returns full run details including per-step outputs, status, and duration metrics |

---

## Technical Challenges & Solutions

- **Mid-stream SSE cancellation without corrupting JPA persistence:** Simply toggling an `AtomicBoolean` on client disconnect only stopped execution *between* pipeline stages, leaving active Ollama HTTP streams running. Capturing the Virtual Thread's `Future<?>` and calling `future.cancel(true)` on `SseEmitter` timeout/error/disconnect aborts `OllamaClient` immediately, while clearing the thread interrupt flag (`Thread.interrupted()`) right before `runHistoryService.save(result)` ensures the `CANCELLED` run persists cleanly to H2.
- **Unbuffered SSE through Docker Nginx:** Default Nginx reverse-proxy buffering holds SSE chunks until the buffer fills, breaking token-by-token streaming. Configuring `proxy_buffering off`, `proxy_http_version 1.1`, and `proxy_set_header Connection ""` in `frontend/nginx.conf` preserves real-time delivery in containers.
- **Per-step history without N+1 queries:** `GET /api/runs` returns a per-step breakdown for every run in exactly 2 SELECTs: the runs, plus one parameter-free join over all steps without LOB columns, grouped in memory. This avoids both N+1 detail fetches and an `IN` clause that grows with history size.
- **Honest median waterfall:** the frontend computes each stage's median only from previous `COMPLETED` steps of the same pipeline, matched by step and agent; stages with no samples show no ghost bar instead of an invented number.
- **Container-to-host Ollama connectivity:** `Config.load()` was extended with optional 12-Factor environment overrides (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`) paired with `host.docker.internal:host-gateway` in `docker-compose.yml`, keeping local development and deterministic unit tests untouched.

---

## Testing

```bash
# Backend — 72 JUnit 5 unit + Spring Boot MockMvc/H2 integration tests
mvn -f backend/pom.xml test

# Frontend — 230 Vitest unit + behavior tests (streaming, cancel, navigation, history, Observatorio, errors), then production build
pnpm --dir frontend test --watch=false
pnpm --dir frontend build
```

GitHub Actions (`.github/workflows/ci.yml`) runs the backend tests and the frontend tests + build on every push and pull request.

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
8. Pages with one job each, a navigation-only top bar, a muted semantic color palette and the Observatorio, with a dev seed of sample runs.

It started as a Swing desktop app; the same hexagonal core now powers the web UI, the Swing UI and the CLI. The Swing UI is legacy and lacks the new console features.

---

## Author

**Chiara Madera**
