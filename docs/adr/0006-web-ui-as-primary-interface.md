---
title: 0006 — Web UI as the primary interface
owner: TBD
sources:
  - frontend/**
  - backend/src/main/java/org/example/api/**
  - backend/src/main/java/org/example/ui/**
  - backend/src/main/java/org/example/Main.java
  - docker-compose.yml
  - README.md
verified: 40d6304
status: current
---

# 0006. Web UI (Angular + Spring Boot, Docker Compose) as the primary interface

- **Status:** accepted
- **Date:** 2026-12-27 (confirmed by the user in the documentation conversation; the web UI exists since `8bcca51`, Compose packaging since `a7cf79b`)
- **Deciders:** the user (project maintainer)
- **Affects:** frontend, Spring Boot API, Swing UI, CLI, packaging

## Context

- The project started as a Swing desktop app (README "Origin & Evolution"; `Main.java` opens `AgentUI`, or `Console` with `--console`).
- Pipelines, history and the instrument console exist only in the web UI: `AgentUI` and `Console` use `AgentRegistry` and never reference `PipelineRegistry` or the run history. The README marks them as "Legacy desktop & CLI adapters" that "run single agents on the same Java core (no pipelines or console features)".
- Today the app ships as two containers (`docker-compose.yml`: `backend` on 8080, `frontend` nginx on 4200) and needs Ollama on the host ([0002](0002-local-llm-ollama.md)).

## Decision

We will keep the Angular web UI served next to the Spring Boot API with Docker Compose as the primary interface (option A, the user: "yo lo dejaria asi"). Swing and the CLI stay as legacy adapters on the shared core ([0001](0001-hexagonal-core.md)): they keep working but get no new features.

## Alternatives considered

| Option | Why not |
|---|---|
| B. One executable `.jar` that serves the Angular build, plus `jpackage` installers, with releases built by CI/release-please | Not rejected: deferred. The user kept the current setup; B stays a documented future option. |
| C. Native window with Tauri or Electron and the Spring Boot jar as a sidecar | Two runtimes to ship and heavy installers. |
| D. Bring the Swing UI to parity with the web UI | Two UIs to maintain for the same features. |

## Consequences

- **Good:** one UI to evolve; the console design ([0007](0007-instrument-console-ui.md)), tests and CI target the web stack only.
- **Bad:** running the app needs Docker (or a JDK plus Node for development) and a browser; Swing and CLI users get no pipelines or history.
- **Follow-ups:** if a desktop distribution is needed, start from option B.

## Notes

- 2026-12-29: the Swing adapter was removed ([0013](0013-remove-the-swing-window.md)); the web UI is now the only graphical interface and the text console remains as the second adapter over the core. This answers the open question below for Swing; the console is kept. The decision above is unchanged.

## Open questions

- Should the Swing UI and the CLI eventually be removed, or kept indefinitely as legacy adapters? (owner: TBD)
