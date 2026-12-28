---
title: 0002 — Local LLM through Ollama
owner: TBD
sources:
  - backend/src/main/java/org/example/client/OllamaClient.java
  - backend/src/main/java/org/example/client/LlmClient.java
  - backend/src/main/java/org/example/config/Config.java
  - backend/src/main/resources/application.properties
  - docker-compose.yml
verified: 5b9d53a
status: current
---

# 0002. Local LLM through Ollama

- **Status:** accepted
- **Date:** TBD (Ollama is used since the first commits; env overrides added in `a7cf79b`, 2026-12-27)
- **Deciders:** TBD (owner: project maintainer)
- **Affects:** `OllamaClient`, `Config`, backend container, every agent and pipeline

## Context

- The project began in a university workshop from a starter repository (README "Origin & Evolution").
- All generation goes through the `LlmClient` port ([0001](0001-hexagonal-core.md)); `OllamaClient` is its only implementation.
- Defaults in `backend/src/main/resources/application.properties`: `ollama.url=http://localhost:11434/api/generate`, `ollama.model=llama3.2:3b`, `ollama.timeout.seconds=120`.
- In Docker the backend runs in a container while Ollama runs on the host.

## Decision

We will call a locally running Ollama server over HTTP and never a hosted LLM API:

- `OllamaClient` posts to the configured `/api/generate` URL, streams NDJSON chunks, lists models from `/api/tags`, retries connection `IOException`s up to `MAX_ATTEMPTS = 3` with a `200 ms × attempt` pause, fails fast on `HttpTimeoutException` and stops on thread interruption.
- `Config.load` reads `application.properties` and lets `OLLAMA_URL`, `OLLAMA_MODEL` and `OLLAMA_TIMEOUT_SECONDS` override it; the connect timeout is fixed at 10 s (`CONNECT_TIMEOUT`).
- `docker-compose.yml` defaults `OLLAMA_URL` to `http://host.docker.internal:11434/api/generate` and maps `host.docker.internal:host-gateway` so the backend container reaches the host's Ollama.
- The model can be overridden per request (`LlmRequest.model`, `ExecuteRequest.model`).

## Alternatives considered

No alternative LLM provider is recorded in the task documents, the git history or the README.

## Consequences

- **Good:** no API keys and no per-token cost in the code; prompts stay on the user's machine. The README "Container-to-host Ollama connectivity" note records that the env overrides kept local development and unit tests unchanged.
- **Bad:** the user must install Ollama and pull a model before the app works; quality and latency depend on the local model and hardware. `host-gateway` needs a Docker version that supports it.
- **Follow-ups:** none recorded.

> Inferred: the "local-first" goal (`design/orkestra-workbench/design.json` brief: "workbench local-first") is the reason a hosted provider is not used.

## Open questions

- Is support for a hosted provider (a second `LlmClient` adapter) in scope? (owner: TBD)
- Minimum hardware and recommended model: TBD (owner: TBD).
