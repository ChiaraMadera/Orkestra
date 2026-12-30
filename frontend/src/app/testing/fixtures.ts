import type { AgentDto, ModelsResponse, PipelineDto, RunSummaryDto } from '../core/models/api.models';

/**
 * Data shared by the workbench specs. Specs whose fixtures differ (other ids, English copy, more
 * pipelines) keep their own local versions or derive them with the builders below.
 */

/** The reference catalog: one two-stage pipeline (Spanish copy). */
export const PIPELINES: PipelineDto[] = [
  {
    id: 'code-dev-pipeline',
    displayName: 'Pipeline de Desarrollo',
    description: 'Código -> Review',
    steps: [
      { stepId: 'generate-code', agentId: 'code-generator', displayName: 'Generar código' },
      { stepId: 'review-code', agentId: 'code-reviewer', displayName: 'Code review' },
    ],
  },
];

export const AGENTS: AgentDto[] = [
  { id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' },
];

/** A single English-copy agent, shared by the specs that use English catalog names. */
export const AGENTS_EN: AgentDto[] = [
  { id: 'code-generator', displayName: 'Code generator', inputLabel: 'Specification' },
];

/** A single installed model. */
export const MODELS: ModelsResponse = { defaultModel: 'llama3.2:3b', models: ['llama3.2:3b'] };

/** Two installed models, for the specs that exercise the model picker. */
export const MODELS_TWO: ModelsResponse = {
  defaultModel: 'llama3.2:3b',
  models: ['llama3.2:3b', 'qwen2.5:7b'],
};

/** A completed run of the reference pipeline (the "new" run in most specs); override what differs. */
export function makeRun(overrides: Partial<RunSummaryDto> = {}): RunSummaryDto {
  return {
    id: 'run-42',
    pipelineId: 'code-dev-pipeline',
    pipelineName: 'Pipeline de Desarrollo',
    model: 'llama3.2:3b',
    status: 'COMPLETED',
    totalDurationMs: 2500,
    stepCount: 2,
    createdAt: '2026-01-11T12:00:00Z',
    ...overrides,
  };
}

export const NEW_RUN: RunSummaryDto = makeRun();

/** An older failed run of the same pipeline, saved under a previous name. */
export const OLD_RUN: RunSummaryDto = makeRun({
  id: 'run-1',
  pipelineName: 'Corrida anterior',
  model: 'qwen2.5:7b',
  status: 'FAILED',
  totalDurationMs: 800,
  createdAt: '2026-01-10T12:00:00Z',
});
