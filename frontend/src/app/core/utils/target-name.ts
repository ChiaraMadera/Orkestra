import { AgentDto, PipelineDto } from '../models/api.models';

/** Prefix the backend gives the single-step pipeline of an agent run (`agent:<agentId>`). */
const AGENT_PREFIX = 'agent:';

/**
 * The name a saved run is shown under: the current catalog display name of its pipeline (or, for
 * an `agent:<id>` run, of its agent), so runs persisted under an older name read the same as new
 * ones. Falls back to the stored name when the id is not in the catalog (removed, or not loaded).
 */
export function targetName(
  run: { pipelineId: string; pipelineName: string },
  pipelines: readonly PipelineDto[],
  agents: readonly AgentDto[],
): string {
  const found = run.pipelineId.startsWith(AGENT_PREFIX)
    ? agents.find((a) => a.id === run.pipelineId.slice(AGENT_PREFIX.length))
    : pipelines.find((p) => p.id === run.pipelineId);
  return found?.displayName ?? run.pipelineName;
}
