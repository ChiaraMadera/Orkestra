---
title: Glossary
owner: TBD
sources:
  - backend/src/main/java/org/example/pipeline/**
  - backend/src/main/java/org/example/agents/**
  - backend/src/main/java/org/example/api/web/PipelineExecutionController.java
  - backend/src/main/java/org/example/api/web/ApiDtos.java
  - backend/src/main/java/org/example/api/persistence/**
  - frontend/src/app/core/models/api.models.ts
  - frontend/src/app/core/utils/latency.ts
  - frontend/src/app/core/utils/presets.ts
  - frontend/src/app/core/state/workbench.store.ts
  - frontend/src/app/core/utils/observatory.ts
  - backend/src/main/java/org/example/api/seed/DevSeedRunner.java
  - backend/src/main/resources/application-seed.properties
verified: e7a13ae
status: current
---

# Glossary

Code identifiers and UI labels are partly Spanish (for example "Ejecutar", "Corrección"); this glossary uses the identifiers as they appear in code.

| Term | Meaning | Not to be confused with | In code |
|---|---|---|---|
| <a id="agent"></a>Agent | A named LLM role: a system prompt, an input label and a temperature, run against one model. Eight are registered (see [scope](architecture/scope.md#agents)). | Step (an agent's use inside a pipeline) | `AgentDefinition`, `AgentRegistry.defaultRegistry`, `PromptAgent` |
| <a id="pipeline"></a>Pipeline | An ordered, linear list of steps run one after another; a step failure or cancellation ends the pipeline. Three are registered (see [scope](architecture/scope.md#pipelines)). | Run (one execution of a pipeline) | `PipelineDefinition`, `PipelineRegistry.defaultRegistry`, `AgentPipelineExecutor.execute` |
| <a id="step"></a>Step (stage) | One position in a pipeline: a `stepId`, the `agentId` it runs and a function that builds its input from the pipeline context. The UI calls it a stage (the waterfall row). The same agent can appear in two pipelines with different step ids (`test-generator` is `generate-tests` and `regression-test`). | Agent | `PipelineStep`, `StepResult`, `StepRunEntity`; UI: `pipeline-stage` component |
| <a id="pipeline-context"></a>Pipeline context | What a step can read: the original input, the previous step's output and the outputs of all completed steps by `stepId`. | — | `PipelineContext.originalInput`, `previousOutput`, `outputOf` |
| Target | What the user runs: a pipeline or a single agent (mode `pipeline` / `agent`). | — | `WorkbenchMode` (`api.models.ts`), `targetKey` (`presets.ts`) |
| Single-agent run | Running one agent alone; the API wraps it in a one-step pipeline whose id is `agent:<agentId>` and stores it like any run. | Pipeline run | `PipelineExecutionController.streamAgent`, `agentTargetId` (`latency.ts`) |
| <a id="run"></a>Run | One execution of a target, saved once at the end with its input, model, status, total duration and steps. Identified by a UUID. | Pipeline (the definition) | `PipelineResult`, `PipelineRunEntity` (table `pipeline_runs`), `RunHistoryService.save` |
| <a id="execution-status"></a>Execution status | Final status of a run or step: `COMPLETED`, `FAILED` or `CANCELLED`. | Step lifecycle | `ExecutionStatus` |
| Step lifecycle | UI-only status of a stage during a run: `PENDING`, `RUNNING`, then an execution status. | Execution status (persisted) | `StepLifecycle` (`api.models.ts`) |
| Duration | Wall-clock milliseconds measured with `System.nanoTime()`: per step (`durationMs`) and per run (`totalDurationMs`). | Median | `AgentPipelineExecutor.elapsedMs` |
| <a id="median"></a>Median | In the waterfall, per stage, the median `durationMs` of previous runs of the same target, using only `COMPLETED` steps that match both `stepId` and `agentId`, excluding the current run; for an even count, the mean of the two middle values; rounded to whole ms. With no samples it is `null` and no ghost bar is drawn. | Mean, or a target | `median`, `stageMedians` (`frontend/src/app/core/utils/latency.ts`) |
| Waterfall | The per-stage latency chart: stages laid back to back on a shared time scale, each with its measured bar and a median ghost bar; the running stage grows live with an "ahora" marker. | — | `layoutStages`, `scaleDomain` (`latency.ts`); `pipeline-stage` component |
| Preset (example) | A sample input offered for the selected target. | — | `PromptPreset`, `TargetPresets` (`presets.ts`) |
| Model | The Ollama model name a run uses; the request may override the configured default (`OLLAMA_MODEL`). | — | `LlmRequest.model`, `OllamaClient.resolveModel`, `CatalogController.listModels` |
| <a id="sse-events"></a>SSE events | Named events on `POST /api/{pipelines,agents}/{id}/stream`: `step_started`, `step_chunk` (a piece of generated text), `step_completed`, `step_failed`, `pipeline_completed`, `pipeline_failed`, `pipeline_cancelled`, and `run_saved` (carries the saved run id; not sent after a cancellation). | — | `PipelineEvent.type()`, `ApiDtos.RunSavedEvent`, `PipelineExecutionController.sendRaw`; consumed in `WorkbenchStore` |
| Cancellation | Stopping a run mid-stream: the browser aborts the request and the backend interrupts the step's thread; the run is saved as `CANCELLED`. | Failure | See [NFR](architecture/nfr.md#cancellation-and-timeouts) |
| <a id="observatorio"></a>Observatorio | The `/observatorio` page: it compares models per pipeline stage by latency and completion rate, with `n` always shown. Its parts are the "Instrumentos" panel, the "Carta de observación", the "Lectura" panel and the "Bitácora". See [ADR 0009](adr/0009-observatory-compares-models-by-latency-and-completion.md). | Waterfall (the live latency chart of one run in the Workbench) | `ObservatoryPage` (`pages/observatory-page/`), `buildObservatory` (`observatory.ts`) |
| <a id="observation"></a>Observation | One persisted step of one run, as the Observatorio sees it: pipeline, model, stage, status, duration and the run's creation time. | Run (all the steps of one execution) | `Observation`, `observationKey` (`observatory.ts`) |
| <a id="instrument"></a>Instrument | A model, in the Observatorio's vocabulary. It has a hue and a shape (○ □ △) chosen by its alphabetical index modulo 3. | Agent | `ObservatoryModel`, `MODEL_SLOTS` (`observatory.ts`), `ModelGlyph` |
| <a id="band"></a>Band | One pipeline stage (`stepId`) in the chart of the Observatorio: a horizontal strip on a shared time axis, with one mark per observation and a median tick per model. | Step (the definition in the pipeline) | `Stage` (`observatory.ts`), `ObservatoryChart` |
| <a id="mejor"></a>"Mejor" | The model shown as best for a stage: among the [eligible](#eligible) models, the lowest median duration; ties by completion rate, then `n`, then name. With none eligible the stage shows "n<3: insuficiente", "Ninguno llega a 80 %" or "Sin datos"; there is no quality score. | A quality ranking | `pickBest`, `noBestText` (`observatory.ts`) |
| <a id="eligible"></a>Eligible ("Elegible") | A model in a stage that may compete for "Mejor": `n ≥ 3` completed steps and at least 80 % of its observed steps completed. The best model of the stage can be another one. | Best | `eligible`, `MIN_SAMPLES`, `MIN_RATE` (`observatory.ts`); the "Elegible" row in the "Lectura" panel |
| <a id="seed-profile"></a>Seed profile | The Spring profile `seed`: it inserts 60 deterministic sample runs into a separate H2 file (`./data/orkestra-seed`) so the Observatorio can be shown without touching the real history. Never active by default or in Docker. | Run history (the real one, `./data/agentes-ia`) | `DevSeedRunner`, `application-seed.properties` |
