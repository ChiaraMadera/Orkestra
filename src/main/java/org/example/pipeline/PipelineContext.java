package org.example.pipeline;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Contexto inmutable acumulado durante la ejecución de un pipeline.
 * Permite a cada paso acceder a la entrada original y a las salidas de pasos previos.
 */
public record PipelineContext(
        String originalInput,
        String previousOutput,
        List<StepResult> completedSteps
) {
    public PipelineContext {
        Objects.requireNonNull(originalInput, "originalInput");
        completedSteps = completedSteps == null ? List.of() : List.copyOf(completedSteps);
    }

    /** Busca la salida de un paso previo por su {@code stepId}. */
    public Optional<String> outputOf(String stepId) {
        return completedSteps.stream()
                .filter(step -> step.stepId().equals(stepId))
                .map(StepResult::output)
                .findFirst();
    }
}
