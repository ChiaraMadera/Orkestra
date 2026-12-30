---
title: System context (C4 level 1)
owner: TBD
sources:
  - README.md
  - docker-compose.yml
  - backend/src/main/resources/application.properties
  - backend/src/main/java/org/example/client/OllamaClient.java
  - frontend/src/index.html
  - frontend/angular.json
  - frontend/package.json
verified: 40d6304
status: current
---

# System context

Orkestra lets one developer run predefined multi-agent LLM pipelines on their own machine and compare stage latency across runs (see [scope](scope.md)). The only system it depends on at run time is a local Ollama server. Web fonts (IBM Plex Sans, JetBrains Mono) are bundled into the frontend build from `@fontsource` packages (`frontend/angular.json` `styles`), so the browser makes no third-party request.

```mermaid
flowchart LR
    dev(["Developer<br/>Runs pipelines and single agents,<br/>reads streamed output and run history"])
    orkestra["<b>Orkestra</b><br/>Multi-agent pipeline workbench<br/>with run history"]
    ollama["Ollama<br/>(external, local)<br/>Serves LLM models"]
    dev -->|"Browser (HTTP) or terminal"| orkestra
    orkestra -->|"POST /api/generate (streaming JSON lines), GET /api/tags"| ollama
```

| Actor or system | Role | Integration | Owner |
|---|---|---|---|
| Developer | The only user; no accounts or roles exist ([scope](scope.md#non-goals)) | Web UI at `http://localhost:4200`; text console (`mvn -f backend/pom.xml exec:java`) | — |
| Ollama | Generates text for every agent step and lists installed models | HTTP to `ollama.url` (default `http://localhost:11434/api/generate`; `http://host.docker.internal:11434/api/generate` in Docker), `OllamaClient` | User (runs it locally; not part of this repository) |

The internals are in [containers](c4-containers.md). Why a local LLM: [ADR 0002](../adr/0002-local-llm-ollama.md).
