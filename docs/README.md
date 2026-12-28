---
title: Orkestra documentation
owner: TBD
sources:
  - README.md
  - README.es.md
verified: f80746d
status: current
---

# Orkestra — documentation

Orkestra is a local-first multi-agent pipeline workbench: it chains LLM agents running on a local Ollama into pipelines, streams each stage live and keeps a run history with per-stage latency. The project overview, screenshot and API table are in the [root README](../README.md) ([Español](../README.es.md)).

## Run it locally

Follow the [Quick Start in the root README](../README.md#quick-start): Docker Compose (`docker compose up --build`, then `http://localhost:4200`) or local development with JDK 21, Maven, Node 22 and pnpm. Either way, Ollama must be running with at least one model pulled.

## Start here

- [Scope](architecture/scope.md): what Orkestra is and is not, its pipelines, agents and interfaces.
- [Glossary](glossary.md): pipeline, step, agent, run, SSE events, median.
- [System context](architecture/c4-context.md): the developer, Orkestra, Ollama and Google Fonts (C4 level 1).
- [Containers](architecture/c4-containers.md): SPA, API, H2, legacy Swing/CLI and the shared core, plus the API surface (C4 level 2).
- [Non-functional requirements](architecture/nfr.md): privacy, timeouts, cancellation, persistence, accessibility, runtimes and CI.

## Decisions

| ADR | Decision |
|---|---|
| [0001](adr/0001-hexagonal-core.md) | Framework-free hexagonal core shared by every interface. |
| [0002](adr/0002-local-llm-ollama.md) | Local LLM through Ollama. |
| [0003](adr/0003-sse-streaming-with-cancellation.md) | SSE named events over `fetch`, virtual threads and `Future.cancel(true)`. |
| [0004](adr/0004-embedded-h2-run-history.md) | Spring Data JPA with an embedded H2 file database for run history. |
| [0005](adr/0005-run-summary-step-projection.md) | Per-step run summaries through a parameter-free projection join. |
| [0006](adr/0006-web-ui-as-primary-interface.md) | Web UI (Angular + Spring Boot, Docker Compose) as the primary interface. |
| [0007](adr/0007-instrument-console-ui.md) | Instrument console as the UI design. |

## Planned

- User stories with acceptance criteria, each criterion linked to the test that proves it (not written yet).

## Not documented yet

Security (auth, threat model), operations (config, errors, runbooks) and generated API contracts do not exist yet; the relevant gaps are listed as open questions in [NFR](architecture/nfr.md#open-questions) and [containers](architecture/c4-containers.md#open-questions).

## Keeping this current

Every document lists the code it describes (`sources`) and the commit it was last checked at (`verified`). Run `/skill:architecture-docs check` to see what changed since, and `/skill:architecture-docs update` to bring it up to date.
