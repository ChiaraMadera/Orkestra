import { describe, expect, it } from 'vitest';
import { AgentDto, PipelineDto } from '../models/api.models';
import { targetName } from './target-name';

const PIPELINES: PipelineDto[] = [
  { id: 'code-dev-pipeline', displayName: 'Código → Tests → Review', description: '', steps: [] },
];
const AGENTS: AgentDto[] = [{ id: 'code-generator', displayName: 'Generador de código', inputLabel: 'Especificación' }];

describe('targetName', () => {
  it('prefers the current catalog name of a known pipeline over the stored one', () => {
    const run = { pipelineId: 'code-dev-pipeline', pipelineName: 'Pipeline de Desarrollo (Código → Tests → Review)' };
    expect(targetName(run, PIPELINES, AGENTS)).toBe('Código → Tests → Review');
  });

  it('resolves an agent run ("agent:<id>") by the agent id', () => {
    const run = { pipelineId: 'agent:code-generator', pipelineName: 'Generador viejo' };
    expect(targetName(run, PIPELINES, AGENTS)).toBe('Generador de código');
  });

  it('falls back to the stored name when the id is not in the catalog', () => {
    expect(targetName({ pipelineId: 'removed-pipeline', pipelineName: 'Pipeline antiguo' }, PIPELINES, AGENTS)).toBe(
      'Pipeline antiguo',
    );
    expect(targetName({ pipelineId: 'agent:removed', pipelineName: 'Agente antiguo' }, PIPELINES, AGENTS)).toBe(
      'Agente antiguo',
    );
  });

  it('does not confuse a pipeline id with an agent of the same id', () => {
    const agents: AgentDto[] = [{ id: 'code-dev-pipeline', displayName: 'Agente homónimo', inputLabel: '' }];
    expect(targetName({ pipelineId: 'code-dev-pipeline', pipelineName: 'X' }, [], agents)).toBe('X');
  });

  it('falls back to the stored name while the catalog is empty (not loaded or failed)', () => {
    expect(targetName({ pipelineId: 'code-dev-pipeline', pipelineName: 'Guardado' }, [], [])).toBe('Guardado');
  });
});
