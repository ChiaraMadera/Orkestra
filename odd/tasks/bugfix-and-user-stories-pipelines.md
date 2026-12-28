# Pipelines: Bug fix and User stories

Objective: Add two pipelines to the existing linear engine, Bug fix (Diagnosis → Fix → Regression test) and User stories (Requirement → Stories with acceptance criteria → Gherkin scenarios), and make the frontend pipeline-aware (placeholder, examples, readable text output).
Branch: `feat/bugfix-and-user-stories-pipelines` (stacked on `feat/redesign-instrument-console` @ `25d1e24`) | Runners: `mvn -f backend/pom.xml test`, `CI=true pnpm --dir frontend test --watch=false`, `pnpm --dir frontend build`.

## Specs

- **S1 (Bug fix pipeline):** "yo agregaria dos pipelines mas el BugFix". Pipeline id `bugfix-pipeline`, display name "Diagnóstico → Corrección → Test de regresión". Steps: (1) diagnosis, a new agent `bug-diagnoser`, whose input is the original input (code plus error/stack trace pasted together); (2) fix, a new agent `bug-fixer`, whose input is the original input plus the diagnosis; (3) regression test, the existing `test-generator` agent, whose input is the original input plus the fixed code, asking for a JUnit 5 test that fails on the original bug and passes with the fix. Each step uses `PipelineContext` (originalInput, previousOutput, stepResults).
- **S2 (User stories pipeline):** "que te parece historias de usuario?" + "Los dos pipelines". Pipeline id `user-stories-pipeline`, display name "Historias → Criterios → Gherkin". Steps: (1) a new agent `story-writer` writes 3 to 5 user stories in a fixed format ("Como <rol>, quiero <acción>, para <beneficio>") with acceptance criteria; (2) a new agent `gherkin-writer` writes Gherkin `Feature`/`Scenario` blocks from the original requirement plus the stories. Output is structured text, not code. Prompts keep outputs bounded for `llama3.2:3b`.
- **S3 (Pipeline-aware composer):** the prompt placeholder and the "Ejemplos" list depend on the selected pipeline or agent. The code pipeline keeps its current examples; Bug fix gets at least one realistic example (code plus an exception stack trace); User stories gets at least one realistic requirement. Selecting a pipeline shows only its own examples.
- **S4 (Readable text output):** stage output that is text or Markdown (stories, Gherkin, diagnosis) reads well in the output panel: wrapped lines, no horizontal code scroll for prose, and the copy button preserved. Code output keeps the current code presentation.
- Prompts follow the existing convention (Spanish system prompts under `backend/src/main/java/org/example/prompts/`). New agents are registered like the existing ones. README API tables and pipeline lists are updated.

## Tasks

- [x] **T1** (`S1`, `S2`) — route: `gentle-ai-worker` — Backend: 4 new agents + prompts, 2 pipeline definitions, registry and API tests, README. Risk: none (additive) | Commit: see L3
- [x] **T2** (`S3`, `S4`) — route: `gentle-ai-worker` — Frontend: per-pipeline placeholder and examples, readable text output, tests. Risk: none | Commit: see L4

## Log

- **L1:** User requests verbatim: "que otros pipelines se podrian hacer?", then "yo agregaria dos pipelines mas el BugFix y que te parece historias de usuario?", then the choice "Los dos pipelines".
- **L2:** The parent checked the engine: each step receives `PipelineContext(originalInput, previousOutput, stepResults)` via `inputMapper` (`AgentPipelineExecutor.java:88`), so the fix step can see both the original code plus stack trace and the diagnosis. T1 and T2 run in parallel on disjoint surfaces. The ids are fixed in S1/S2 so the frontend can key on them.
- **L3:** T1: 4 agents (Spanish prompts with fixed sections and length caps; Gherkin uses `# language: es`) and the 2 pipelines. Backend 66/66 green. The prompts are untested against the real model.
- **L4:** T2: per-target presets and placeholder (`core/utils/presets.ts`); text output for bug-diagnoser, story-writer and gherkin-writer (`core/utils/output-kind.ts`). Frontend 85/85 green, and the agent ids match T1. Feature closed; the prompts are pending a real-model trial by the user.
