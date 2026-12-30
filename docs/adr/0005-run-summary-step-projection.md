---
title: 0005 — Run summaries with a step projection query
owner: TBD
sources:
  - backend/src/main/java/org/example/api/persistence/PipelineRunRepository.java
  - backend/src/main/java/org/example/api/persistence/RunHistoryService.java
  - backend/src/main/java/org/example/api/persistence/StepSummaryRow.java
  - backend/src/main/java/org/example/api/persistence/PipelineRunEntity.java
  - backend/src/main/java/org/example/api/web/ApiDtos.java
  - backend/src/main/resources/application.properties
  - odd/tasks/redesign-instrument-console.md
verified: 5b9d53a
status: current
---

# 0005. Per-step run summaries through a parameter-free projection join

- **Status:** accepted
- **Date:** 2026-12-27 (`40f5af3`, replaced by `5cfa63b` "load run step summaries with a constant-size query")
- **Deciders:** TBD (owner: project maintainer); prompted by native review findings R3-002/R4-002
- **Affects:** `GET /api/runs`, history table and latency waterfall in the frontend

## Context

- The redesign needed the per-stage duration of every run in the history (spec S2 in `odd/tasks/redesign-instrument-console.md`), but `RunSummaryDto` carried only `totalDurationMs` (log L2).
- `PipelineRunEntity.steps` is `FetchType.LAZY` and `spring.jpa.open-in-view=false`, so steps must be loaded inside the service transaction.
- `StepRunEntity.output` is a `@Lob`; summaries do not need it.

## Decision

We will build run summaries with exactly two SELECTs, independent of history size:

1. `PipelineRunRepository.findAllByOrderByCreatedAtDesc()` loads the runs.
2. `PipelineRunRepository.findAllStepSummaries()` runs one JPQL join with no parameters, projecting into `StepSummaryRow` (run id, step index, step id, agent id, display name, status, duration) without LOB columns, ordered by run then step index.

`RunHistoryService.listRecent` (`@Transactional(readOnly = true)`) groups the rows by run id in memory and adds them to each `RunSummaryDto` as an additive, optional field. Steps stay LAZY and open-in-view stays off.

## Alternatives considered

| Option | Why not |
|---|---|
| Fetch every run's detail (eager steps or one detail query per run, N+1) | Spec S2 requires "no N+1 detail fetching"; L2 chose an additive breakdown on the summary endpoint instead. |
| One step query with an `IN` list of run ids (first version, `40f5af3`) | Review findings R3-002/R4-002 (log L3): "the IN clause grows with history size; use a join or subquery instead". Replaced by the join in the L5 follow-up. |

## Consequences

- **Good:** a constant number of queries and binds; no output text is loaded for the list (README "Per-step history without N+1 queries").
- **Bad:** the step query reads the steps of the runs in the requested window (`createdAt >= oldest returned run`), so runs that share the boundary timestamp may be read and then ignored; the projection must be kept in sync with `RunStepSummaryDto`.
- **Follow-ups:** none recorded.

## Open questions

- Resolved: `GET /api/runs` takes an optional `limit` (default 500, range 1 to 1000). Cursor pagination is still not implemented (owner: TBD).
