---
title: 0003 — SSE streaming with cancellation
owner: TBD
sources:
  - backend/src/main/java/org/example/api/web/PipelineExecutionController.java
  - backend/src/main/java/org/example/api/config/CoreConfig.java
  - backend/src/main/java/org/example/pipeline/AgentPipelineExecutor.java
  - backend/src/main/java/org/example/pipeline/PipelineEvent.java
  - backend/src/main/java/org/example/client/OllamaClient.java
  - frontend/src/app/core/services/sse-stream.service.ts
  - frontend/src/app/core/state/run.store.ts
  - frontend/nginx.conf
verified: e7a13ae
status: current
---

# 0003. SSE named events over fetch, virtual threads and `Future.cancel(true)`

- **Status:** accepted
- **Date:** 2026-12-26 (`fc4f1d2`, fixed in `f70b1e1` "interrupt virtual thread on SSE disconnect")
- **Deciders:** TBD (owner: project maintainer)
- **Affects:** Spring Boot API, Angular frontend, nginx proxy, `OllamaClient`, run history

## Context

- A pipeline runs several LLM calls in sequence; each stage streams tokens and can take long (`SSE_TIMEOUT_MS` is 15 minutes in `PipelineExecutionController`).
- The run is started with a JSON body (`POST /api/pipelines/{id}/stream`, `POST /api/agents/{id}/stream`, spec S3 in `odd/tasks/multi-agent-pipeline-api.md`), and the user must be able to cancel it (spec S4 in `odd/tasks/angular-frontend.md`: "cancel in-flight backend streams on user click").
- README "Technical Challenges & Solutions": toggling only an `AtomicBoolean` on disconnect stopped execution *between* stages and left the active Ollama HTTP stream running.

## Decision

We will stream each run as Server-Sent Events with named events and cancel it end to end:

- **Backend:** `PipelineExecutionController.startStream` returns an `SseEmitter` and submits the run to `streamingExecutor` (`Executors.newVirtualThreadPerTaskExecutor()` in `CoreConfig`). Each `PipelineEvent` is sent with `event.type()` as the SSE event name, then `run_saved` with the run id.
- **Cancellation:** `onCompletion`, `onTimeout` and `onError` set the `cancelled` flag and call `Future.cancel(true)`, which interrupts the virtual thread; `OllamaClient` checks `Thread.currentThread().isInterrupted()` per chunk and `AgentPipelineExecutor` returns a `CANCELLED` result. `Thread.interrupted()` clears the flag before `runHistoryService.save(result)` so the cancelled run is persisted.
- **Heartbeat:** nothing is written while a step is blocked in an LLM call, so a dead client would go unnoticed. `startStream` schedules, on the daemon `sseHeartbeatScheduler` bean (`CoreConfig`), an SSE comment (`: keep-alive`) every `app.sse.heartbeat-seconds` seconds (default 15). If the write fails, the same cancel path runs (`cancelled=true`, `Future.cancel(true)`), so a disconnect mid-step interrupts the in-flight call and the run (pipeline or single agent) is persisted as `CANCELLED`. The heartbeat is cancelled when the task finishes or the emitter completes, times out or errors. `SseEmitter.send` is synchronized, so heartbeat and event writes never interleave.
- **Frontend:** `SseStreamService.stream` uses `fetch` with a `ReadableStream` reader and `parseSseBuffer`, and an `AbortSignal`; `RunStore` owns the `AbortController` and aborts on cancel and on destroy.
- **Proxy:** `frontend/nginx.conf` disables buffering for `/api/` (`proxy_buffering off`, `proxy_http_version 1.1`, `Connection ""`, `proxy_read_timeout 900s`).

## Alternatives considered

| Option | Why not |
|---|---|
| Cooperative cancellation only (`AtomicBoolean` checked between stages) | README "Technical Challenges": it left the active Ollama stream running until the stage ended. It is kept as a second check (`cancelled::get`) alongside the interrupt. |

> Inferred: the browser `EventSource` API only supports `GET` without a body or abort, which is why the frontend uses `fetch`; no document records this comparison.

## Consequences

- **Good:** tokens reach the UI as they are generated; closing the tab, losing the connection or clicking cancel stops the Ollama call mid-stream (a silent disconnect is detected within one heartbeat interval) and the run is still saved as `CANCELLED`.
- **Bad:** the frontend maintains its own SSE parser (`parseSseBuffer`); `parseSseBuffer` must keep ignoring comment lines (`:`) and comment-only blocks; every proxy in front of the API must disable buffering and must not drop comments; the interrupt flag must be cleared before JPA writes, an ordering that is easy to break.
- **Follow-ups:** none recorded. Superseded gap: before the heartbeat, a disconnect was only noticed on the next write, so an in-flight call ran to completion (characterized by `SseDisconnectCancelsRunTest`).

## Open questions

- Was WebSocket or `EventSource` evaluated? Nothing in the repository says so (owner: TBD).
