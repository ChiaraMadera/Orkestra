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

**Orkestra** is a local-first **multi-agent pipeline workbench** powered by [Ollama](https://ollama.com/), **Java 21**, **Spring Boot 3.3**, and **Angular 22**. It chains specialized development agents (*Code Generator → JUnit 5 Test Generator → Code Reviewer*), streams every stage live over **Server-Sent Events (SSE)** with real mid-stream cancellation, and persists execution history and per-step latency metrics in **H2 / JPA**.

<!-- Add a screenshot or GIF of Orkestra running at docs/orkestra-demo.png and uncomment:
![Orkestra Workbench Demo](docs/orkestra-demo.png)
-->

---

## Key Engineering Highlights

- **Hexagonal Architecture (Ports & Adapters):** The entire agent, prompt, pipeline, and LLM client core is framework-free Java 21. The same domain powers the Spring Boot REST/SSE API, a Swing desktop UI, and a CLI mode without duplicating business logic.
- **Typed Multi-Agent Orchestration:** Chained execution (`code-generator` → `test-generator` → `code-reviewer`) using Java 21 `sealed interface` events (`PipelineEvent`) and immutable `record` contracts.
- **Real-Time SSE Streaming & Cooperative Cancellation:** Requests execute on Java 21 **Virtual Threads** (`Executors.newVirtualThreadPerTaskExecutor()`). Clicking **Cancel** in Angular aborts the `fetch` stream, triggering `Future.cancel(true)` on the backend to immediately interrupt the Ollama HTTP stream.
- **Persisted Run History & Metrics:** Every pipeline and single-agent run is stored via Spring Data JPA + H2 with per-step outputs, status, model, and execution duration (`ms`).
- **Modern Angular 22 UI:** Standalone components, Signals, Zoneless change detection, dark-mode-first *Studio Obsidian* theme (FOUC-free `<meta name="color-scheme">` + `light-dark()`), interactive horizontal pipeline rail, quick-start presets, and WCAG AA accessibility.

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

Open `http://localhost:4200`, pick one of the quick-start presets (e.g., *Clase Money inmutable*), and run the pipeline to watch all three stages stream live and persist to the history sidebar.

> **Legacy desktop & CLI adapters** still run against the exact same Java core:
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
│       │   ├── prompts/      # Isolated system prompts: desarrollo (code, tests, review),
│       │   │                 #   bugfix (diagnosis, fix), historias (stories, Gherkin), texto (translator)
│       │   ├── client/       # LlmClient (port), OllamaClient (streaming, retries, /api/tags)
│       │   ├── config/       # Strict config validation + 12-Factor env overrides
│       │   ├── api/          # Spring Boot adapter: REST, SSE, CORS, JPA/H2
│       │   └── ui/           # Swing desktop & CLI adapters
│       └── test/             # Unit & Spring Boot MockMvc/H2 integration tests
├── frontend/
│   ├── Dockerfile            # Multi-stage Node 22 + pnpm + Nginx
│   ├── nginx.conf            # /api/ proxy with proxy_buffering off for live SSE
│   └── src/app/
│       ├── core/models/      # TypeScript contracts mirroring backend ApiDtos
│       ├── core/services/    # ApiService, SseStreamService (Fetch + AbortController), ThemeService
│       └── app.*             # Studio Obsidian workbench, pipeline rail, history & a11y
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
| `GET` | `/api/runs` | Returns persisted execution history ordered by newest first, including a per-step breakdown (`steps`: index, agent, status, `durationMs`) without outputs |
| `GET` | `/api/runs/{id}` | Returns full run details including per-step outputs, status, and duration metrics |

---

## Technical Challenges & Solutions

- **Mid-stream SSE cancellation without corrupting JPA persistence:** Simply toggling an `AtomicBoolean` on client disconnect only stopped execution *between* pipeline stages, leaving active Ollama HTTP streams running. Capturing the Virtual Thread's `Future<?>` and calling `future.cancel(true)` on `SseEmitter` timeout/error/disconnect aborts `OllamaClient` immediately, while clearing the thread interrupt flag (`Thread.interrupted()`) right before `runHistoryService.save(result)` ensures the `CANCELLED` run persists cleanly to H2.
- **Unbuffered SSE through Docker Nginx:** Default Nginx reverse-proxy buffering holds SSE chunks until the buffer fills, breaking token-by-token streaming. Configuring `proxy_buffering off`, `proxy_http_version 1.1`, and `proxy_set_header Connection ""` in `frontend/nginx.conf` preserves real-time delivery in containers.
- **Container-to-host Ollama connectivity:** `Config.load()` was extended with optional 12-Factor environment overrides (`OLLAMA_URL`, `OLLAMA_MODEL`, `OLLAMA_TIMEOUT_SECONDS`) paired with `host.docker.internal:host-gateway` in `docker-compose.yml`, keeping local development and deterministic unit tests untouched.

---

## Testing

```bash
# Backend — 55 JUnit 5 + Spring Boot MockMvc/H2 integration tests
mvn -f backend/pom.xml test

# Frontend — Vitest unit tests + production bundle check
pnpm --dir frontend test --watch=false
pnpm --dir frontend build
```

---

## Origin & Evolution

This project started in the **AI Agents Workshop** (*Taller de Agentes de IA*) taught by **Emilio Mayer** at **Universidad Provincial de Córdoba (UPC)**, based on the [workshop starter repository](https://github.com/EmilioM1983/taller-aplicaciones-con-ia).

Beyond the initial workshop base, it was independently evolved into **Orkestra**:
1. Decoupled domain architecture (`AgentRegistry`, `PromptAgent`, `LlmClient`), real streaming, retries, cancellation, and automated unit tests.
2. Pure-Java multi-agent pipeline engine (`org.example.pipeline`) with specialized JUnit 5 test generation and code review agents.
3. Fullstack migration: Spring Boot 3.3.5 REST & SSE API with Java 21 Virtual Threads and H2/JPA execution history.
4. Modern Angular 22 workbench with dark-mode-first *Studio Obsidian* design, interactive pipeline rail, quick-start presets, and WCAG AA accessibility.
5. Clean monorepo layout (`backend/` + `frontend/`) with Docker Compose packaging.

---

## Author

**Chiara Madera**
