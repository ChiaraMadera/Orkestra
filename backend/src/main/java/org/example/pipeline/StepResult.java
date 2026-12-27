package org.example.pipeline;

import java.util.Objects;

/**
 * Resultado y métricas de ejecución de un paso individual dentro de un pipeline.
 */
public record StepResult(
        String stepId,
        String agentId,
        String displayName,
        String model,
        String output,
        long durationMs,
        ExecutionStatus status,
        String errorMessage
) {
    public StepResult {
        Objects.requireNonNull(stepId, "stepId");
        Objects.requireNonNull(agentId, "agentId");
        Objects.requireNonNull(displayName, "displayName");
        Objects.requireNonNull(status, "status");
        if (durationMs < 0) {
            throw new IllegalArgumentException("durationMs no puede ser negativo");
        }
    }
}
