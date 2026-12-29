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
  - frontend/src/styles.css
  - frontend/src/app/components/observatory-race/**
  - frontend/src/app/components/observatory-sparkline/**
  - frontend/src/app/components/stage-section/**
verified: 03ee780
status: current
---

# Glossary

Code identifiers and UI labels are partly Spanish (for example "Ejecutar", "Corrección"); this glossary uses the identifiers as they appear in code.

| Term | Meaning | Not to be confused with | In code |
|---|---|---|---|
| <a id="agent"></a>Agent | A named LLM role: a system prompt, an input label and a temperature, run against one model. Eight are registered (see [scope](architecture/scope.md#agents)). | Step (an agent's use inside a pipeline) | `AgentDefinition`, `AgentRegistry.defaultRegistry`, `PromptAgent` |
| <a id="pipeline"></a>Pipeline | An ordered, linear list of steps run one after another; a step failure or cancellation ends the pipeline. Three are registered (see [scope](architecture/scope.md#pipelines)). | Run (one execution of a pipeline) | `PipelineDefinition`, `PipelineRegistry.defaultRegistry`, `AgentPipelineExecutor.execute` |
| <a id="step"></a>Step (stage) | One position in a pipeline: a `stepId`, the `agentId` it runs and a function that builds its input from the pipeline context. The UI calls it a stage (a section in the Workbench column, a row in the waterfall of the run detail page). The same agent can appear in two pipelines with different step ids (`test-generator` is `generate-tests` and `regression-test`). | Agent | `PipelineStep`, `StepResult`, `StepRunEntity`; UI: `pipeline-stage` component |
| <a id="pipeline-context"></a>Pipeline context | What a step can read: the original input, the previous step's output and the outputs of all completed steps by `stepId`. | — | `PipelineContext.originalInput`, `previousOutput`, `outputOf` |
| Target | What the user runs: a pipeline or a single agent (mode `pipeline` / `agent`). | — | `WorkbenchMode` (`api.models.ts`), `targetKey` (`presets.ts`) |
| Single-agent run | Running one agent alone; the API wraps it in a one-step pipeline whose id is `agent:<agentId>` and stores it like any run. | Pipeline run | `PipelineExecutionController.streamAgent`, `agentTargetId` (`latency.ts`) |
| <a id="run"></a>Run | One execution of a target, saved once at the end with its input, model, status, total duration and steps. Identified by a UUID. | Pipeline (the definition) | `PipelineResult`, `PipelineRunEntity` (table `pipeline_runs`), `RunHistoryService.save` |
| <a id="execution-status"></a>Execution status | Final status of a run or step: `COMPLETED`, `FAILED` or `CANCELLED`. | Step lifecycle | `ExecutionStatus` |
| Step lifecycle | UI-only status of a stage during a run: `PENDING`, `RUNNING`, then an execution status. | Execution status (persisted) | `StepLifecycle` (`api.models.ts`) |
| Duration | Wall-clock milliseconds measured with `System.nanoTime()`: per step (`durationMs`) and per run (`totalDurationMs`). | Median | `AgentPipelineExecutor.elapsedMs` |
| <a id="median"></a>Median | In the waterfall, per stage, the median `durationMs` of previous runs of the same target, using only `COMPLETED` steps that match both `stepId` and `agentId`, excluding the current run; for an even count, the mean of the two middle values; rounded to whole ms. With no samples it is `null` and no ghost bar is drawn. | Mean, or a target | `median`, `stageMedians` (`frontend/src/app/core/utils/latency.ts`) |
| Waterfall | A per-stage latency chart: stages laid back to back on a shared time scale, each with its measured bar and a median ghost bar. It is the chart of the run detail page (`/historial/:id`); the Workbench column draws the same idea as one section per stage on a shared axis, the running stage in amber. | Race (one row per model in the Observatorio) | `layoutStages`, `scaleDomain` (`latency.ts`); `pipeline-stage` and `stage-section` components |
| Preset (example) | A sample input offered for the selected target. | — | `PromptPreset`, `TargetPresets` (`presets.ts`) |
| Model | The Ollama model name a run uses; the request may override the configured default (`OLLAMA_MODEL`). | — | `LlmRequest.model`, `OllamaClient.resolveModel`, `CatalogController.listModels` |
| <a id="sse-events"></a>SSE events | Named events on `POST /api/{pipelines,agents}/{id}/stream`: `step_started`, `step_chunk` (a piece of generated text), `step_completed`, `step_failed`, `pipeline_completed`, `pipeline_failed`, `pipeline_cancelled`, and `run_saved` (carries the saved run id; not sent after a cancellation). | — | `PipelineEvent.type()`, `ApiDtos.RunSavedEvent`, `PipelineExecutionController.sendRaw`; consumed in `WorkbenchStore` |
| Cancellation | Stopping a run mid-stream: the browser aborts the request and the backend interrupts the step's thread; the run is saved as `CANCELLED`. | Failure | See [NFR](architecture/nfr.md#cancellation-and-timeouts) |
| <a id="observatorio"></a>Observatorio | The `/observatorio` page: it compares models per pipeline stage by latency and completion rate, with `n` always shown. It is one [reading column](#reading-column): the filters as a sentence, per stage the "Mejor" sentence and one [race](#race) per model, and the exact numbers and the "Bitácora" folded under "Ver datos". See [ADR 0009](adr/0009-observatory-compares-models-by-latency-and-completion.md) and [ADR 0011](adr/0011-reading-column-interface.md). | Waterfall (the latency chart of one run) | `ObservatoryPage` (`pages/observatory-page/`), `buildObservatory` (`observatory.ts`) |
| <a id="observation"></a>Observation | One persisted step of one run, as the Observatorio sees it: pipeline, model, stage, status, duration and the run's creation time. | Run (all the steps of one execution) | `Observation`, `observationKey` (`observatory.ts`) |
| <a id="instrument"></a>Instrument | A model, in the vocabulary of the Observatorio design (S1 of `odd/tasks/observatorio.md`). It has a hue and a shape (○ □ △) chosen by its alphabetical index modulo 3, shown next to its name in each race. | Agent | `ObservatoryModel`, `MODEL_SLOTS` (`observatory.ts`), `ModelGlyph` |
| <a id="race"></a>Race ("carrera") | One row of the Observatorio per model inside a stage: a bar from 0 to its median, a point per observation on the same time scale (✕ for a failed step, a hollow □ for a cancelled one), a [trend](#trend) line and the completion rate. A model with n < 3 is drawn hollow, dim and with "n<3". | Run (one execution) | `ObservatoryRace` (`components/observatory-race/`), `cellStats`, `raceOrder` (`observatory.ts`) |
| <a id="trend"></a>Trend | Per model and stage, the change of its duration over time: the median of the recent half of its COMPLETED steps minus the median of the older half, in time order (the recent half takes the odd one out). Positive means slower. With fewer than 4 completed steps it is not computed and shows "—". | A ranking, or a quality score | `trendDelta`, `MIN_TREND_SAMPLES`, `formatDelta` (`observatory.ts`); `ObservatorySparkline` |
| <a id="reading-column"></a>Reading column | The single centered column (`--column-width` 928px) that the Workbench and the Observatorio use: the answer first, the evidence under it, one control style, no side panels. | The top bar | `.reading-column`, `--column-width` (`frontend/src/styles.css`); [ADR 0011](adr/0011-reading-column-interface.md) |
| <a id="mejor"></a>"Mejor" | The model shown as best for a stage: among the [eligible](#eligible) models, the lowest median duration; ties by completion rate, then `n`, then name. It is shown as the sentence "Mejor: <modelo> · <mediana> · n=<n>", plus a gray clause when a faster model with n ≥ 3 was excluded for completing under 80 %. With none eligible the stage reads "Sin ganador: pocas ejecuciones (n<3)", "Sin ganador: ninguno llega a 80 % completadas" or "Sin datos"; there is no quality score, and "Falla menos" has no declared winner (reliability is the completion column). | "Más rápido", or a quality ranking | `pickBest`, `bestSentence`, `fasterExcluded` (`observatory.ts`) |
| <a id="eligible"></a>Eligible | A model in a stage that may compete for "Mejor": `n ≥ 3` completed steps and at least 80 % of its observed steps completed. The best model of the stage can be another one. | Best | `eligible`, `MIN_SAMPLES`, `MIN_RATE` (`observatory.ts`) |
