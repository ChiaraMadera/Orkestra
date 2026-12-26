package org.example.pipeline;

/**
 * Eventos emitidos durante la ejecución en streaming de un pipeline multi-agente.
 */
public sealed interface PipelineEvent permits
        PipelineEvent.StepStarted,
        PipelineEvent.StepChunk,
        PipelineEvent.StepCompleted,
        PipelineEvent.StepFailed,
        PipelineEvent.PipelineCompleted,
        PipelineEvent.PipelineCancelled,
        PipelineEvent.PipelineFailed {

    /** Tipo de evento estable para serialización (SSE / logs). */
    String type();

    record StepStarted(
            int stepIndex,
            int totalSteps,
            String stepId,
            String agentId,
            String displayName,
            String model
    ) implements PipelineEvent {
        @Override
        public String type() {
            return "step_started";
        }
    }

    record StepChunk(
            int stepIndex,
            String stepId,
            String chunk
    ) implements PipelineEvent {
        @Override
        public String type() {
            return "step_chunk";
        }
    }

    record StepCompleted(
            int stepIndex,
            StepResult result
    ) implements PipelineEvent {
        @Override
        public String type() {
            return "step_completed";
        }
    }

    record StepFailed(
            int stepIndex,
            StepResult result
    ) implements PipelineEvent {
        @Override
        public String type() {
            return "step_failed";
        }
    }

    record PipelineCompleted(PipelineResult result) implements PipelineEvent {
        @Override
        public String type() {
            return "pipeline_completed";
        }
    }

    record PipelineCancelled(PipelineResult result) implements PipelineEvent {
        @Override
        public String type() {
            return "pipeline_cancelled";
        }
    }

    record PipelineFailed(PipelineResult result) implements PipelineEvent {
        @Override
        public String type() {
            return "pipeline_failed";
        }
    }
}
