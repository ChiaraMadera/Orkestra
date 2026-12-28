---
title: Scope
owner: TBD
sources:
  - README.md
  - backend/src/main/java/org/example/pipeline/PipelineRegistry.java
  - backend/src/main/java/org/example/agents/AgentRegistry.java
  - backend/src/main/java/org/example/Main.java
  - backend/src/main/java/org/example/ui/AgentUI.java
  - backend/src/main/java/org/example/ui/Console.java
  - backend/src/main/java/org/example/api/web/CatalogController.java
  - backend/src/main/java/org/example/api/web/PipelineExecutionController.java
  - backend/src/main/java/org/example/api/web/RunController.java
  - backend/pom.xml
  - docker-compose.yml
verified: 5b9d53a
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
- Persist every run with per-step status, model and duration, and show a latency waterfall against the [median](../glossary.md#median) of previous runs (`RunHistoryService`, `frontend/src/app/core/utils/latency.ts`).
- Keep the domain core framework-free so several interfaces can share it (`CoreConfig` wires the pure core into Spring; `Main` wires it into Swing and CLI).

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
| Web workbench (Angular SPA + Spring Boot API) | Primary | Pipelines and single agents | Yes, H2 | `ApiApplication` (`spring-boot-maven-plugin` `mainClass`), `frontend/src/main.ts` |
| Swing desktop (`AgentUI`) | Legacy | Single agents only | No; can export a result to a text file (`ResultExporter`, `exports/`) | `Main` without arguments (`mvn -f backend/pom.xml exec:java`) |
| CLI (`Console`) | Legacy | Single agents only | No | `Main --console` |

`AgentUI` and `Console` receive only an `AgentRegistry` and an `LlmClient` (`Main.main`), so they cannot run pipelines. See [containers](c4-containers.md) for how they share the core.

## Open questions

- Is the single-user, local-only scope a deliberate product decision or a current limitation? (owner: TBD)
- Should the Swing and CLI adapters be kept, frozen or removed? The README calls the Swing UI legacy. (owner: TBD)
