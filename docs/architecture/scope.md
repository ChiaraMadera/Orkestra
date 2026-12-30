---
title: Scope
owner: TBD
sources:
  - README.md
  - backend/src/main/java/org/example/pipeline/PipelineRegistry.java
  - backend/src/main/java/org/example/agents/AgentRegistry.java
  - backend/src/main/java/org/example/Main.java
  - backend/src/main/java/org/example/ui/Console.java
  - backend/src/main/java/org/example/api/web/CatalogController.java
  - backend/src/main/java/org/example/api/web/PipelineExecutionController.java
  - backend/src/main/java/org/example/api/web/RunController.java
  - backend/pom.xml
  - docker-compose.yml
  - frontend/src/app/app.routes.ts
  - frontend/src/app/pages/**
  - frontend/src/app/components/prompt-bar/**
  - frontend/src/app/components/run-column/**
  - frontend/src/app/components/stage-section/**
  - frontend/src/app/components/observatory-stage/**
  - frontend/src/app/components/observatory-race/**
  - frontend/src/styles.css
  - frontend/src/app/core/utils/observatory.ts
verified: 40d6304
status: current
---

# Scope

## What Orkestra is

Orkestra is a local-first multi-agent pipeline workbench. A user picks a [pipeline](../glossary.md#pipeline) or a single [agent](../glossary.md#agent), writes an input, and the backend runs each [step](../glossary.md#step) against a local Ollama model, streaming the output live over SSE and saving the [run](../glossary.md#run) with per-step durations (`README.md`, `PipelineExecutionController.startStream`, `RunHistoryService.save`).

## Who it is for

> Inferred: a single developer on their own machine who wants to chain LLM prompts (code, bug fixing, user stories) with a local model and compare stage latency across runs. Evidence: everything binds to `localhost` by default (`application.properties`: `ollama.url`, `app.cors.allowed-origins`), there is no user model or authentication (no `spring-boot-starter-security` in `backend/pom.xml`, no user entity under `backend/src/main/java/org/example/api/persistence/`), and the project grew out of a workshop (`README.md`, "Origin & Evolution").

## Goals

- Run the three predefined pipelines and any of the eight agents against a local Ollama model (`PipelineRegistry.defaultRegistry`, `AgentRegistry.defaultRegistry`).
- Stream every stage live and let the user cancel mid-stream (see [NFR: cancellation](nfr.md#cancellation-and-timeouts)).
- Persist every run with per-step status, model and duration, and show each stage on a shared time axis against the [median](../glossary.md#median) of previous runs (`RunHistoryService`, `frontend/src/app/core/utils/latency.ts`, `stage-row.ts`).
- Compare models per pipeline stage by latency and completion rate in the [Observatorio](../glossary.md#observatorio) (`frontend/src/app/core/utils/observatory.ts`; [ADR 0009](../adr/0009-observatory-compares-models-by-latency-and-completion.md)).
- Keep the domain core framework-free so several interfaces can share it (`CoreConfig` wires the pure core into Spring; `Main` wires it into the text console).

## Non-goals

Verified against the code at the commit in the front matter:

| Non-goal | Evidence |
|---|---|
| Multi-user or multi-tenant use | No user, account or owner field in `PipelineRunEntity` / `StepRunEntity`; `GET /api/runs` returns every run (`RunController.listRuns`). |
| Authentication and authorization | No Spring Security dependency in `backend/pom.xml`; no auth filter or config under `backend/src/main/java/org/example/api/config/`. |
| A hosted or internet-facing service | Defaults target `localhost` (`application.properties`, `docker-compose.yml` `APP_CORS_ALLOWED_ORIGINS: http://localhost:4200`); no deployment target other than Docker Compose exists in the repository. |
| User-defined pipelines or agents | Both registries are built in code (`defaultRegistry()`); no endpoint creates or edits them (`CatalogController` is read-only). |
| Hosted LLM providers | `LlmClient` has a single implementation, `OllamaClient`. |
| Deleting or editing run history | `RunController` exposes only `GET /api/runs` and `GET /api/runs/{id}`. |

## Pages

The web UI has four pages, each with one job; the top bar is navigation only (brand, Workbench, Historial, Observatorio) and identical on all of them ([ADR 0008](../adr/0008-pages-with-one-job-and-a-navigation-only-top-bar.md), `frontend/src/app/app.routes.ts`). The Workbench and the Observatorio are one centered [reading column](../glossary.md#reading-column) ([ADR 0011](../adr/0011-reading-column-interface.md)), and the app is dark only ([ADR 0012](../adr/0012-dark-only.md)). Any other path redirects to `/`.

| Route | Page | What it is for | Code |
|---|---|---|---|
| `/` | Workbench | The only place where the prompt is written. One column: the prompt, a controls line (Pipeline \| Agente tabs, model select, pipeline or agent select, Ejecutar · Ctrl+Enter or Cancelar), the Ejemplos while idle, then one disclosure section per stage on a shared time axis; the running stage is amber and opens by itself, completed stages fold to a preview. The page title is only for assistive technology. | `pages/workbench-page/`, `components/prompt-bar/`, `components/run-column/`, `components/stage-section/` |
| `/historial` | History | Browse saved runs, grouped by pipeline or agent, newest first; each row opens its run. | `pages/history-page/`, `components/history-panel/` |
| `/historial/:id` | Run detail | Read one saved run with its per-stage outputs (`GET /api/runs/{id}`). | `pages/run-detail-page/` |
| `/observatorio` | Observatorio | Which model performs best per stage, in the same column: the filters as an editable sentence (pipeline, period); per stage the sentence "Mejor: …" (plus a gray clause when a faster model is excluded by the 80 % rule) and one race per model (a bar to the median, a point per run, ✕ and hollow □ marks, a trend line with its change, the completion rate); the exact numbers and the "Bitácora" folded under "Ver datos". Data comes from `GET /api/runs`. | `pages/observatory-page/`, `components/observatory-*/` |

## Pipelines

From `PipelineRegistry.defaultRegistry()`:

| Id | Display name | Steps (`stepId` → `agentId`) |
|---|---|---|
| `code-dev-pipeline` | Código → Tests → Review | `generate-code` → `code-generator`; `generate-tests` → `test-generator`; `review-code` → `code-reviewer` |
| `bugfix-pipeline` | Diagnóstico → Corrección → Test de regresión | `diagnose-bug` → `bug-diagnoser`; `fix-bug` → `bug-fixer`; `regression-test` → `test-generator` |
| `user-stories-pipeline` | Historias → Criterios → Gherkin | `write-stories` → `story-writer`; `write-gherkin` → `gherkin-writer` |

Each step builds its input from the [pipeline context](../glossary.md#pipeline-context): the original input plus earlier outputs (`PipelineStep.inputMapper`, `PipelineContext.outputOf`).

## Agents

From `AgentRegistry.defaultRegistry()` (temperature is the value passed to `AgentDefinition.fromSystemPrompt`):

| Id | Display name | Temperature | Used by pipeline |
|---|---|---|---|
| `code-generator` | Generador de código | 0.2 | `code-dev-pipeline` |
| `text-translator` | Traductor de textos al español | 0.3 | none (single agent only) |
| `test-generator` | Generador de tests JUnit | 0.2 | `code-dev-pipeline`, `bugfix-pipeline` |
| `code-reviewer` | Revisor de código | 0.3 | `code-dev-pipeline` |
| `bug-diagnoser` | Diagnosticador de bugs | 0.2 | `bugfix-pipeline` |
| `bug-fixer` | Corrector de bugs | 0.2 | `bugfix-pipeline` |
| `story-writer` | Redactor de historias de usuario | 0.4 | `user-stories-pipeline` |
| `gherkin-writer` | Redactor de escenarios Gherkin | 0.2 | `user-stories-pipeline` |

## Interfaces

| Interface | Status | Can run | Persists history | Entry point |
|---|---|---|---|---|
| Web UI: Workbench, Historial, Observatorio (Angular SPA + Spring Boot API) | Primary | Pipelines and single agents | Yes, H2 | `ApiApplication` (`spring-boot-maven-plugin` `mainClass`), `frontend/src/main.ts` |
| Text console (`Console`) | Second adapter | Single agents only | No | `Main` (`mvn -f backend/pom.xml exec:java`; the historic `--console` argument is accepted and ignored) |

The web UI is the only graphical interface: the Swing window was removed ([ADR 0013](../adr/0013-remove-the-swing-window.md)). `Console` receives only an `AgentRegistry` and an `LlmClient` (`Main.main`), so it cannot run pipelines. See [containers](c4-containers.md) for how it shares the core.

## Open questions

- Is the single-user, local-only scope a deliberate product decision or a current limitation? (owner: TBD)
- Should the text console be kept as the second adapter or removed too? ([ADR 0013](../adr/0013-remove-the-swing-window.md) kept it because it has tests.) (owner: TBD)
