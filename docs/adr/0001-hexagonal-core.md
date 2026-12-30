---
title: 0001 — Framework-free hexagonal core
owner: TBD
sources:
  - backend/src/main/java/org/example/agents/**
  - backend/src/main/java/org/example/pipeline/**
  - backend/src/main/java/org/example/prompts/**
  - backend/src/main/java/org/example/client/**
  - backend/src/main/java/org/example/config/**
  - backend/src/main/java/org/example/ui/**
  - backend/src/main/java/org/example/api/**
  - backend/src/main/java/org/example/Main.java
verified: 40d6304
status: current
---

# 0001. Framework-free hexagonal core

- **Status:** accepted
- **Date:** 2026-12-26 (pipeline core `0549d73`, API `fc4f1d2`); the ports were introduced earlier in `38a79f0` and `294dc36` (2026-12-04)
- **Deciders:** TBD (owner: project maintainer)
- **Affects:** agents, pipelines, Spring Boot API, Swing UI, CLI

## Context

- The project started as a Swing desktop app with a CLI mode (`Main.java`: no arguments opens `AgentUI`, `--console` runs `Console`).
- Agents depend on the `LlmClient` interface, not on HTTP: its Javadoc calls it the "output port" towards a language model so tests can replace it without running Ollama (`client/LlmClient.java`). `OllamaClient` is the only production implementation.
- The multi-agent pipeline spec asked for a "framework-agnostic `org.example.pipeline` package" and an API that exposes "the hexagonal domain" while "preserving existing CLI/Swing behavior" (`odd/tasks/multi-agent-pipeline-api.md` objective and S1, S3).
- The packages `agents`, `pipeline`, `prompts`, `client`, `config` and `ui` import no `org.springframework` or `jakarta` types (checked with `grep` at `5b9d53a`).

## Decision

We keep agents (`AgentRegistry`, `AgentDefinition`, `PromptAgent`, `IAgent`), prompts (`prompts/**`), the pipeline engine (`AgentPipelineExecutor`, `PipelineRegistry`, `PipelineEvent`) and the `LlmClient` port as plain Java 21 with no framework dependency. Each interface is an adapter that composes the core:

- **Spring Boot API:** `api/config/CoreConfig.java` turns `Config`, `OllamaClient`, `AgentRegistry`, `PipelineRegistry` and `AgentPipelineExecutor` into beans ("Cablea el núcleo puro de dominio (sin dependencias de Spring)"). `ApiApplication` lives in `org.example.api`, so component scanning stays out of the core.
- **Swing UI and CLI:** `Main.java` is the composition root; it builds `Config` and `OllamaClient` once and injects them into `AgentUI` or `Console`.

In code review: no Spring, JPA or servlet import in `agents`, `pipeline`, `prompts`, `client` or `config`.

## Alternatives considered

No alternative is recorded in the task documents, the git history or the README.

## Consequences

- **Good:** the core is unit-tested without Spring or Ollama (`LlmClient` defaults let test doubles skip streaming; `AgentPipelineExecutor` takes an injectable `LongSupplier` clock). The same agents run in three interfaces without duplicated logic (README "Hexagonal Architecture").
- **Bad:** one Maven module holds both the core and every adapter (`backend/pom.xml` has a single artifact, `agentesIA`), so the boundary is a convention, not enforced by the build. The Swing and CLI adapters lag behind: they run single agents only (see [0006](0006-web-ui-as-primary-interface.md)).
- **Follow-ups:** none recorded.

> Inferred: the boundary could be enforced with a separate Maven module or an architecture test; nothing in the repository does this today.

## Notes

- 2026-12-29: the Swing adapter (`AgentUI`) was removed ([0013](0013-remove-the-swing-window.md)). The text console (`Console`) remains, so the core still serves the REST/SSE API and the console: two adapters, not three. The decision above is unchanged.

## Enforcement

`backend/src/test/java/org/example/ArchitectureTest.java` (ArchUnit) fails the build if the core (`pipeline`, `agents`, `prompts`) depends on `api`, `ui`, Spring or JPA, if the outbound client leaf (`client`, `config`, `dtos`) depends on the core or adapters, or if the console depends on the REST adapter or Spring.
