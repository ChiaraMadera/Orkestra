package org.example.api.web;

import org.example.pipeline.ExecutionStatus;

import java.time.Instant;
import java.util.List;

/**
 * Contratos JSON inmutables expuestos por la API REST y SSE.
 */
public final class ApiDtos {

    private ApiDtos() {
    }

    public record AgentDto(String id, String displayName, String inputLabel) {
    }

    public record PipelineStepDto(String stepId, String agentId, String displayName) {
    }

    public record PipelineDto(String id, String displayName, String description, List<PipelineStepDto> steps) {
    }

    public record ModelsResponse(String defaultModel, List<String> models) {
    }

    public record ExecuteRequest(String input, String model) {
    }

    public record RunSavedEvent(String runId) {
    }

    public record RunSummaryDto(
            String id,
            String pipelineId,
            String pipelineName,
            String model,
            ExecutionStatus status,
            long totalDurationMs,
            int stepCount,
            Instant createdAt,
            List<RunStepSummaryDto> steps
    ) {
    }

    /**
     * Desglose liviano de un paso dentro de un resumen de corrida (sin salida).
     */
    public record RunStepSummaryDto(
            int stepIndex,
            String stepId,
            String agentId,
            String displayName,
            ExecutionStatus status,
            long durationMs
    ) {
    }

    public record StepRunDto(
            int stepIndex,
            String stepId,
            String agentId,
            String displayName,
            String model,
            String output,
            long durationMs,
            ExecutionStatus status,
            String errorMessage
    ) {
    }

    public record RunDetailDto(
            String id,
            String pipelineId,
            String pipelineName,
            String originalInput,
            String model,
            ExecutionStatus status,
            long totalDurationMs,
            String errorMessage,
            Instant createdAt,
            List<StepRunDto> steps
    ) {
    }

    public record ErrorResponse(int status, String error, String message) {
    }
}
