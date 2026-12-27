package org.example.api.persistence;

import org.example.pipeline.ExecutionStatus;

/**
 * Proyección liviana de un paso persistido (sin salida ni error) para armar resúmenes del historial.
 */
public record StepSummaryRow(
        String runId,
        int stepIndex,
        String stepId,
        String agentId,
        String displayName,
        ExecutionStatus status,
        long durationMs
) {
}
