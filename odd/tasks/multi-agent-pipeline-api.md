# Multi-Agent Pipeline Core & Spring Boot API

Objective: Build the pure-Java Multi-Agent Pipeline core (Code Generator -> JUnit Test Generator -> Code Reviewer) and expose the hexagonal domain via a Spring Boot 3.3.5 REST + SSE API with run/step persistence and metrics, preserving existing CLI/Swing behavior.
Branch: `feat/multi-agent-pipeline-api` | Delivery strategy: `ask-on-risk` | Test runner: `mvn test -o` | Forecast: ~750 authored changed lines across 2 work-unit commits.

## Specs

- **S1 (Pure-Java Multi-Agent Pipeline Core):** Implement a framework-agnostic `org.example.pipeline` package that chains agents sequentially (default pipeline: `code-generator` -> `test-generator` -> `code-reviewer`) passing prior outputs forward, emits structured streaming `PipelineEvent`s (step started, chunk, step completed with duration/model, step failed, pipeline completed/cancelled/failed), supports cooperative cancellation, and records per-step latency and model metrics in `PipelineResult`.
- **S2 (New Specialized Development Agents):** Add `TestGeneratorPrompt` (JUnit 5 tests) and `CodeReviewerPrompt` (actionable code review) and register them in `AgentRegistry.defaultRegistry()` without breaking existing `code-generator` and `text-translator` agents, `Console`, or `AgentUI`.
- **S3 (Spring Boot 3.3.5 REST + SSE API):** Upgrade `pom.xml` to Spring Boot 3.3.5 (`spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `h2`, `spring-boot-starter-test`) while keeping `org.example.Main` (CLI/Swing) working. Expose REST endpoints (`GET /api/agents`, `GET /api/pipelines`, `GET /api/models`, `GET /api/runs`, `GET /api/runs/{id}`) and SSE streaming endpoints (`POST /api/agents/{id}/stream`, `POST /api/pipelines/{id}/stream`) with client-disconnect cancellation and CORS configured for Angular (`http://localhost:4200`).
- **S4 (Execution History & Metrics Persistence):** Persist each pipeline/agent run and its steps (agentId, displayName, model, output, durationMs, status, errorMessage, timestamps) via Spring Data JPA + H2 (file/memory configurable) so execution history and per-step metrics are queryable via REST.
- **S5 (Verification & Compatibility):** All existing unit tests pass without regressions, new unit and Spring Boot integration tests pass with `mvn test -o`, and each work unit has its own Conventional Commit.

## Tasks

- [x] **T1** (`S1`, `S2`, `S5`) — route: `inline` — Pure-Java Multi-Agent Pipeline core (`org.example.pipeline`), `TestGeneratorPrompt`, `CodeReviewerPrompt`, `AgentRegistry` update, and deterministic JUnit 5 tests (RED -> GREEN). Status: `done` | Commit: `0549d73` | Risk: `none`
- [x] **T2** (`S3`, `S4`, `S5`) — route: `inline` — Spring Boot 3.3.5 backend (`ApiApplication`, REST + SSE controllers, JPA entities/repositories for runs & step metrics, CORS, integration tests). Status: `done` (verified + blocker fixed) | Commits: `fc4f1d2`, `f70b1e1` | Risk: `item 4 (SSE async concurrency), item 5 (pom.xml Spring Boot dependencies)`

## Log

- **L1 (2026-12-26):** User authorized Step 1 verbatim:
  > "Quiero que pienses que podriamos hacer con este proyecto en terminos de diferencial , donde podemos sacarle el jugo para mostrar en un cv"
  > "hoy en dia, a lo que venga. Me gustaria mas backend pero todas las ofertas laborales son para senior y tal vez tenga mas posibilidades como fullstack"
  > "Manejo, React; TypeScript, NextJs y quiero aprender Angular"
  > "vamos por la primera opcion"
  > "lo que mas piden en el mercado laboral de esas dos"
  > "empecemos con el paso 1"
- **L2 (2026-12-26):** Verified baseline `mvn test -q` exits 0. Verified Spring Boot 3.3.5 (`spring-boot-starter-web`, `spring-boot-starter-data-jpa`, `h2`) is cached in `~/.m2/repository`. Created feature branch `feat/multi-agent-pipeline-api` from `main` (`89e2983`).
