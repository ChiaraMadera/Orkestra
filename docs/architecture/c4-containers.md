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
verified: 5b9d53a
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
| Web SPA | Angular 22, standalone components, signals | Pick a pipeline or agent, stream stages into the latency waterfall, cancel, browse history | `frontend/src/app/` | Docker: static files in `nginx:1.27-alpine`, port 80 published as `4200` (`frontend/Dockerfile`, `docker-compose.yml`). Dev: `pnpm --dir frontend start` on `:4200` |
| API | Spring Boot 3.3.5 on Java 21, virtual threads | REST catalog and history, SSE execution, cancellation, persistence | `backend/src/main/java/org/example/api/` (`ApiApplication`) | Docker: `eclipse-temurin:21-jre-alpine`, non-root user `orkestra`, port `8080` (`backend/Dockerfile`). Dev: `mvn -f backend/pom.xml spring-boot:run` |
| Run history | H2 file database via Spring Data JPA | Stores runs (`pipeline_runs`) and their steps | `api/persistence/` | File `./data/agentes-ia`; in Docker, volume `orkestra_data` at `/app/data` |
| Desktop and CLI | Swing (FlatLaf) / `System.in` | Run one agent at a time; Swing can export the result to a text file | `backend/src/main/java/org/example/ui/`, `Main` | Not containerized: `mvn -f backend/pom.xml exec:java` (add `-Dexec.args="--console"` for the CLI) |
| Domain core | Plain Java 21 | Agent and pipeline registries, `AgentPipelineExecutor`, `LlmClient` port with `OllamaClient` | `agents/`, `pipeline/`, `prompts/`, `client/`, `config/` | Library inside the backend jar |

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
