package org.example.pipeline;

import java.util.Objects;
import java.util.function.Function;

/**
 * Paso declarativo dentro de un {@link PipelineDefinition}.
 */
public record PipelineStep(
        String stepId,
        String agentId,
        String displayName,
        Function<PipelineContext, String> inputMapper
) {
    public PipelineStep {
        requireText(stepId, "stepId");
        requireText(agentId, "agentId");
        requireText(displayName, "displayName");
        Objects.requireNonNull(inputMapper, "inputMapper");
    }

    /**
     * Crea un paso que recibe la salida del paso anterior (o la entrada original si es el primero).
     */
    public static PipelineStep of(String stepId, String agentId, String displayName) {
        return new PipelineStep(
                stepId,
                agentId,
                displayName,
                ctx -> ctx.previousOutput() != null ? ctx.previousOutput() : ctx.originalInput()
        );
    }

    private static void requireText(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("'" + field + "' no puede estar vacío");
        }
    }
}
