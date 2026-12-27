export type ExecutionStatus = 'COMPLETED' | 'FAILED' | 'CANCELLED';
export type StepLifecycle = 'PENDING' | 'RUNNING' | ExecutionStatus;
export type WorkbenchMode = 'pipeline' | 'agent';

export interface AgentDto {
  id: string;
  displayName: string;
  inputLabel: string;
}

export interface PipelineStepDto {
  stepId: string;
  agentId: string;
  displayName: string;
}

export interface PipelineDto {
  id: string;
  displayName: string;
  description: string;
  steps: PipelineStepDto[];
}

export interface ModelsResponse {
  defaultModel: string;
  models: string[];
}

export interface ExecuteRequest {
  input: string;
  model: string | null;
}

export interface StepResultDto {
  stepId: string;
  agentId: string;
  displayName: string;
  model: string;
  output: string;
  durationMs: number;
  status: ExecutionStatus;
  errorMessage: string | null;
}

export interface PipelineResultDto {
  pipelineId: string;
  pipelineName: string;
  originalInput: string;
  model: string;
  steps: StepResultDto[];
  totalDurationMs: number;
  status: ExecutionStatus;
  errorMessage: string | null;
}

export interface RunSummaryDto {
  id: string;
  pipelineId: string;
  pipelineName: string;
  model: string;
  status: ExecutionStatus;
  totalDurationMs: number;
  stepCount: number;
  createdAt: string;
}

export interface StepRunDto {
  stepIndex: number;
  stepId: string;
  agentId: string;
  displayName: string;
  model: string;
  output: string;
  durationMs: number;
  status: ExecutionStatus;
  errorMessage: string | null;
}

export interface RunDetailDto {
  id: string;
  pipelineId: string;
  pipelineName: string;
  originalInput: string;
  model: string;
  status: ExecutionStatus;
  totalDurationMs: number;
  errorMessage: string | null;
  createdAt: string;
  steps: StepRunDto[];
}

export interface SseMessage {
  event: string;
  data: unknown;
}

export interface StepViewState {
  stepId: string;
  agentId: string;
  displayName: string;
  model: string;
  output: string;
  durationMs: number | null;
  status: StepLifecycle;
  errorMessage: string | null;
}
