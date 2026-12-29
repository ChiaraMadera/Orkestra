---
title: Containers (C4 level 2)
owner: TBD
sources:
  - docker-compose.yml
  - frontend/nginx.conf
  - frontend/proxy.conf.json
  - frontend/Dockerfile
  - backend/Dockerfile
  - backend/pom.xml
  - backend/src/main/resources/application.properties
  - backend/src/main/java/org/example/Main.java
  - backend/src/main/java/org/example/api/config/CoreConfig.java
  - backend/src/main/java/org/example/api/web/**
  - backend/src/main/java/org/example/api/persistence/**
  - frontend/src/app/core/services/**
  - frontend/src/app/app.routes.ts
  - backend/src/main/java/org/example/api/seed/**
  - backend/src/main/resources/application-seed.properties
verified: e7a13ae
status: current
---

# Containers

Every deployable unit and data store, and how they talk. The web path (SPA → API → Ollama and H2) is the primary one; Swing and CLI are legacy adapters that run on the same Java core in their own JVM process ([scope](scope.md#interfaces)).

```mermaid
flowchart LR
    dev(["Developer"])
    subgraph orkestra["Orkestra"]
        spa["Web SPA<br/><i>Angular 22, served by nginx 1.27<br/>or the Angular dev server</i>"]
        api["API<br/><i>Spring Boot 3.3.5, Java 21</i><br/>REST + SSE"]
        db[("Run history<br/><i>H2 file, JPA</i>")]
        desktop["Desktop and CLI<br/><i>Swing / terminal, Java 21</i><br/>legacy, single agents"]
        core["Domain core<br/><i>plain Java 21 library</i><br/>agents, pipelines, OllamaClient"]
    end
    ollama["Ollama<br/>(external)"]
    exports[("Exported results<br/><i>text files in exports/</i>")]
    dev --> spa
    dev --> desktop
    spa -->|"/api/* JSON over HTTP; SSE via POST + fetch"| api
    api -->|"in-process calls"| core
    api -->|"JPA"| db
    desktop -->|"in-process calls"| core
    desktop -->|"Swing export only"| exports
    core -->|"HTTP /api/generate, /api/tags"| ollama
```

The domain core is not a separate process: it is the code under `backend/src/main/java/org/example/{agents,pipeline,prompts,client,config}` packaged in the same jar as the API and the legacy adapters. It is drawn apart because both runtimes embed it. Rationale: [ADR 0001](../adr/0001-hexagonal-core.md).

| Container | Technology | Responsibility | Code | Deployed as |
|---|---|---|---|---|
| Web SPA | Angular 22, standalone components, signals | Four routed pages (see below): pick a pipeline or agent and stream stages into the latency waterfall, browse and open saved runs, compare models in the Observatorio | `frontend/src/app/` | Docker: static files in `nginx:1.27-alpine`, port 80 published as `4200` (`frontend/Dockerfile`, `docker-compose.yml`). Dev: `pnpm --dir frontend start` on `:4200` |
| API | Spring Boot 3.3.5 on Java 21, virtual threads | REST catalog and history, SSE execution, cancellation, persistence | `backend/src/main/java/org/example/api/` (`ApiApplication`) | Docker: `eclipse-temurin:21-jre-alpine`, non-root user `orkestra`, port `8080` (`backend/Dockerfile`). Dev: `mvn -f backend/pom.xml spring-boot:run` |
| Run history | H2 file database via Spring Data JPA | Stores runs (`pipeline_runs`) and their steps | `api/persistence/` | File `./data/agentes-ia`; in Docker, volume `orkestra_data` at `/app/data`. With the Spring profile `seed` (development only): the separate file `./data/orkestra-seed` |
| Desktop and CLI | Swing (FlatLaf) / `System.in` | Run one agent at a time; Swing can export the result to a text file | `backend/src/main/java/org/example/ui/`, `Main` | Not containerized: `mvn -f backend/pom.xml exec:java` (add `-Dexec.args="--console"` for the CLI) |
| Domain core | Plain Java 21 | Agent and pipeline registries, `AgentPipelineExecutor`, `LlmClient` port with `OllamaClient` | `agents/`, `pipeline/`, `prompts/`, `client/`, `config/` | Library inside the backend jar |

## Routes of the SPA

The SPA is client-side routed (`frontend/src/app/app.routes.ts`); the pages and their jobs are in [scope](scope.md#pages) and the decision is [ADR 0008](../adr/0008-pages-with-one-job-and-a-navigation-only-top-bar.md).

| Route | Page | API calls |
|---|---|---|
| `/` | Workbench | `GET /api/agents`, `/api/pipelines`, `/api/models`; `POST …/stream`; `GET /api/runs` (`WorkbenchStore.init`, then after each run) |
| `/historial` | History | `GET /api/runs` |
| `/historial/:id` | Run detail | `GET /api/runs/{id}` |
| `/observatorio` | Observatorio | `GET /api/runs` (`steps[]`); no endpoint of its own, see [ADR 0009](../adr/0009-observatory-compares-models-by-latency-and-completion.md) |

The History page and the Observatorio read the run list from the one `WorkbenchStore` provided at `App` (`history-panel.ts`, `observatory-page.ts`: `store.runs()`, `store.refreshHistory()`), so they share one list; the run detail page calls `GET /api/runs/{id}` itself.

In Docker, nginx falls back to `index.html` for any path that is not a file (`try_files $uri $uri/ /index.html` in `frontend/nginx.conf`), so deep links such as `/observatorio` survive a reload.

## Seed profile (development only)

`mvn -f backend/pom.xml spring-boot:run -Dspring-boot.run.profiles=seed` activates the Spring profile `seed`: `DevSeedRunner` inserts 60 sample runs into a separate H2 file, `./data/orkestra-seed` (`application-seed.properties`), so the Observatorio can be shown without touching the real history. The default profile and the Docker image never seed ([ADR 0009](../adr/0009-observatory-compares-models-by-latency-and-completion.md)). `spring-boot:run` starts in `backend/`, so the file lands in `backend/data/`, which is git-ignored (`.gitignore`).

## How the SPA reaches the API

The SPA calls relative `/api/...` URLs, and a proxy forwards them so the browser sees a single origin:

| Mode | Proxy | Forwards to | SSE handling |
|---|---|---|---|
| Docker Compose | nginx `location /api/` (`frontend/nginx.conf`) | `http://backend:8080/api/` (Compose service name) | `proxy_buffering off`, `proxy_cache off`, `proxy_http_version 1.1`, `Connection ""`, `proxy_read_timeout 900s` |
| Local dev | Angular dev server, `frontend/proxy.conf.json` | `http://localhost:8080` | Dev-server defaults |

The API also allows CORS from `app.cors.allowed-origins` (`WebCorsConfig`; `http://localhost:4200` by default and in `docker-compose.yml`).

## API surface

| Method | Path | Handler | Response |
|---|---|---|---|
| GET | `/api/agents` | `CatalogController.listAgents` | JSON |
| GET | `/api/pipelines` | `CatalogController.listPipelines` | JSON |
| GET | `/api/models` | `CatalogController.listModels` (calls Ollama `/api/tags`) | JSON |
| POST | `/api/pipelines/{id}/stream` | `PipelineExecutionController.streamPipeline` | `text/event-stream` |
| POST | `/api/agents/{id}/stream` | `PipelineExecutionController.streamAgent` (wraps the agent in a one-step pipeline with id `agent:<agentId>`) | `text/event-stream` |
| GET | `/api/runs` | `RunController.listRuns` | JSON, newest first, step summaries without outputs |
| GET | `/api/runs/{id}` | `RunController.getRun` | JSON with step outputs |

Event names on the stream are defined in the [glossary](../glossary.md#sse-events). Why SSE over POST: [ADR 0003](../adr/0003-sse-streaming-with-cancellation.md). Why the web UI is primary: [ADR 0006](../adr/0006-web-ui-as-primary-interface.md).

## Open questions

- No OpenAPI contract is generated; should `docs/api/` be produced from the controllers? (owner: TBD)
