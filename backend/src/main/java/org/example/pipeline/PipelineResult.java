package org.example.pipeline;

import java.util.List;
import java.util.Objects;

/**
 * Resultado consolidado de una ejecución de pipeline, incluyendo pasos y duración total.
 */
public record PipelineResult(
        String pipelineId,
        String pipelineName,
        String originalInput,
        String model,
        List<StepResult> steps,
        long totalDurationMs,
        ExecutionStatus status,
        String errorMessage
) {
    public PipelineResult {
        Objects.requireNonNull(pipelineId, "pipelineId");
        Objects.requireNonNull(pipelineName, "pipelineName");
        Objects.requireNonNull(originalInput, "originalInput");
        Objects.requireNonNull(status, "status");
        steps = steps == null ? List.of() : List.copyOf(steps);
        if (totalDurationMs < 0) {
            throw new IllegalArgumentException("totalDurationMs no puede ser negativo");
        }
    }
}
