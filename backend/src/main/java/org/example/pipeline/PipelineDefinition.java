package org.example.pipeline;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Set;

/**
 * Definición inmutable de un pipeline multi-agente compuesto por pasos ordenados.
 */
public record PipelineDefinition(
        String id,
        String displayName,
        String description,
        List<PipelineStep> steps
) {
    public PipelineDefinition {
        requireText(id, "id");
        requireText(displayName, "displayName");
        requireText(description, "description");
        Objects.requireNonNull(steps, "steps");
        if (steps.isEmpty()) {
            throw new IllegalArgumentException("El pipeline debe contener al menos un paso");
        }
        Set<String> seenStepIds = new HashSet<>();
        for (PipelineStep step : steps) {
            Objects.requireNonNull(step, "step");
            if (!seenStepIds.add(step.stepId())) {
                throw new IllegalArgumentException("stepId duplicado en pipeline: " + step.stepId());
            }
        }
        steps = List.copyOf(steps);
    }

    private static void requireText(String value, String field) {
        if (value == null || value.isBlank()) {
            throw new IllegalArgumentException("'" + field + "' no puede estar vacío");
        }
    }
}
