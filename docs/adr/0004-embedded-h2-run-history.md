---
title: 0004 — Embedded H2 for run history
owner: TBD
sources:
  - backend/src/main/resources/application.properties
  - backend/src/main/java/org/example/api/persistence/**
  - backend/pom.xml
  - backend/src/main/resources/db/migration/**
  - backend/Dockerfile
  - docker-compose.yml
verified: 40d6304
status: current
---

# 0004. Spring Data JPA with an embedded H2 file database for run history

- **Status:** accepted
- **Date:** 2026-12-26 (`fc4f1d2`)
- **Deciders:** TBD (owner: project maintainer)
- **Affects:** Spring Boot API (`/api/runs`), backend container, run history UI

## Context

- Spec S4 in `odd/tasks/multi-agent-pipeline-api.md`: persist each run and its steps "via Spring Data JPA + H2 (file/memory configurable) so execution history and per-step metrics are queryable via REST".
- The app runs locally for one user (see [0002](0002-local-llm-ollama.md)).

## Decision

We will store runs with Spring Data JPA in an embedded H2 database:

- `application.properties`: `spring.datasource.url=jdbc:h2:file:./data/agentes-ia;AUTO_SERVER=TRUE`, `spring.jpa.hibernate.ddl-auto=validate` (the schema is owned by Flyway, see [0015](0015-flyway-migrations.md); it was `update` before), `spring.jpa.open-in-view=false`, `spring.h2.console.enabled=false` (enabled only by the `dev` profile).
- Tests use an in-memory database (`backend/src/test/resources`: `jdbc:h2:mem:agentes-ia-test`).
- Entities `PipelineRunEntity` (`pipeline_runs`) and `StepRunEntity` (`step_runs`), written by `RunHistoryService.save`.
- In Docker the backend's working directory is `/app` (`backend/Dockerfile`), so the file lands in `/app/data`, mounted on the named volume `orkestra_data` (`docker-compose.yml`).

## Alternatives considered

No alternative database is recorded in the task documents, the git history or the README.

## Consequences

- **Good:** no database server to install or run; history survives container restarts through the volume.
- **Bad:** the schema is versioned with Flyway migrations (see [0015](0015-flyway-migrations.md)); there is no retention or cleanup, so the history grows without bound; the H2 console is enabled with user `sa` and an empty password.
- **Follow-ups:** none recorded.

> Inferred: `AUTO_SERVER=TRUE` lets a second process (for example the H2 console from another JVM) open the same file while the app runs.

## Open questions

- History retention and backup policy: TBD (owner: TBD).
- Should the H2 console stay enabled in the Docker image? (owner: TBD)
- ~~Is a migration tool (Flyway or Liquibase) wanted before the schema changes again?~~ Resolved: Flyway, see [0015](0015-flyway-migrations.md).
