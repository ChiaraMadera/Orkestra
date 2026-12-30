---
title: Orkestra documentation
owner: TBD
sources:
  - README.md
  - README.es.md
  - frontend/src/app/app.routes.ts
  - design/system.md
  - design/system.html
verified: cf5f84e
status: current
---

# Orkestra — documentation

Orkestra is a local-first multi-agent pipeline workbench: it chains LLM agents running on a local Ollama into pipelines, streams each stage live and keeps a run history with per-stage latency, and compares models per stage in the Observatory. The project overview and API table are in the [root README](../README.md) ([Español](../README.es.md)).

## Run it locally

Follow the [Quick Start in the root README](../README.md#quick-start): Docker Compose (`docker compose up --build`, then `http://localhost:4200`) or local development with JDK 21, Maven, Node 22 and pnpm. Either way, Ollama must be running with at least one model pulled.

The [Observatorio](glossary.md#observatorio) shows only your real runs: it needs a few runs with at least two local models to compare anything.

## Start here

- [Scope](architecture/scope.md): what Orkestra is and is not, its pages (Workbench and Observatorio as one reading column, Historial, run detail), pipelines, agents and interfaces (the web UI and the text console).
- [Glossary](glossary.md): pipeline, step, agent, run, SSE events, median, Observatorio, observation, instrument, race, trend, reading column, "Mejor", eligible.
- [System context](architecture/c4-context.md): the developer, Orkestra and Ollama (C4 level 1).
- [Containers](architecture/c4-containers.md): SPA, API, H2, the text console and the shared core, plus the SPA routes and the API surface (C4 level 2).
- [Non-functional requirements](architecture/nfr.md): privacy, timeouts, cancellation, persistence, accessibility (dark-palette contrast, keyboard navigation in the Observatorio rows, the hidden `h1`, the text equivalent in "Ver datos"), runtimes and CI.
- [Design system](../design/system.md) ([HTML sheet](../design/system.html)): tokens and components copied from `frontend/src/styles.css` and the component CSS.

## Decisions

| ADR | Decision |
|---|---|
| [0001](adr/0001-hexagonal-core.md) | Framework-free hexagonal core shared by every interface. |
| [0002](adr/0002-local-llm-ollama.md) | Local LLM through Ollama. |
| [0003](adr/0003-sse-streaming-with-cancellation.md) | SSE named events over `fetch`, virtual threads and `Future.cancel(true)`. |
| [0004](adr/0004-embedded-h2-run-history.md) | Spring Data JPA with an embedded H2 file database for run history. |
| [0005](adr/0005-run-summary-step-projection.md) | Per-step run summaries through a parameter-free projection join. |
| [0006](adr/0006-web-ui-as-primary-interface.md) | Web UI (Angular + Spring Boot, Docker Compose) as the primary interface. |
| [0007](adr/0007-instrument-console-ui.md) | Instrument console as the UI design (superseded by 0011 for the Workbench layout). |
| [0008](adr/0008-pages-with-one-job-and-a-navigation-only-top-bar.md) | Four pages with one job each, a navigation-only top bar, and one store provided at the app. |
| [0009](adr/0009-observatory-compares-models-by-latency-and-completion.md) | The Observatorio compares models by latency and completion, from real runs only. |
| [0010](adr/0010-muted-semantic-color-palette.md) | Muted semantic color palette on the user's dark tokens (its light-theme part is superseded by 0012). |
| [0011](adr/0011-reading-column-interface.md) | The Workbench and the Observatorio as one reading column ("Columna y carreras"). |
| [0012](adr/0012-dark-only.md) | Dark only: no light theme, toggle or theme service. |
| [0013](adr/0013-remove-the-swing-window.md) | Remove the Swing window, FlatLaf and `ResultExporter`; the text console stays as the second adapter. |
| [0014](adr/0014-patchbay-ui-and-english-localization.md) | Unified `1040px` Patchbay UI, warm slate-carbon + pale brass palette, modern web primitives, and full English localization. |
| [0015](adr/0015-flyway-migrations.md) | Flyway migrations replace `ddl-auto=update`; existing H2 files are baselined at version 1. |

## Planned

- User stories with acceptance criteria, each criterion linked to the test that proves it (not written yet).

## Not documented yet

Security (auth, threat model), operations (config, errors, runbooks) and generated API contracts do not exist yet; the relevant gaps are listed as open questions in [NFR](architecture/nfr.md#open-questions) and [containers](architecture/c4-containers.md#open-questions).

## Keeping this current

Every document lists the code it describes (`sources`) and the commit it was last checked at (`verified`). Run `/skill:architecture-docs check` to see what changed since, and `/skill:architecture-docs update` to bring it up to date.
