package org.example.pipeline;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Registro extensible e inmutable de {@link PipelineDefinition}.
 */
public final class PipelineRegistry {

    private final List<PipelineDefinition> definitions;

    private PipelineRegistry(List<PipelineDefinition> definitions) {
        Objects.requireNonNull(definitions, "definitions");
        if (definitions.isEmpty()) {
            throw new IllegalArgumentException("El registro debe contener al menos un pipeline");
        }
        Set<String> seenIds = new HashSet<>();
        for (PipelineDefinition definition : definitions) {
            Objects.requireNonNull(definition, "definition");
            if (!seenIds.add(definition.id())) {
                throw new IllegalArgumentException("ID de pipeline duplicado: " + definition.id());
            }
        }
        this.definitions = List.copyOf(definitions);
    }

    public static PipelineRegistry of(List<PipelineDefinition> definitions) {
        return new PipelineRegistry(definitions);
    }

    /**
     * Registro por defecto con el pipeline de desarrollo: Código -> Tests JUnit -> Code Review.
     */
    public static PipelineRegistry defaultRegistry() {
        PipelineDefinition codeDevPipeline = new PipelineDefinition(
                "code-dev-pipeline",
                "Pipeline de Desarrollo (Código → Tests → Review)",
                "Genera código a partir de una especificación, crea sus tests JUnit 5 y realiza un code review.",
                List.of(
                        new PipelineStep(
                                "generate-code",
                                "code-generator",
                                "Generar código",
                                PipelineContext::originalInput
                        ),
                        new PipelineStep(
                                "generate-tests",
                                "test-generator",
                                "Generar tests JUnit",
                                ctx -> """
                                        Especificación original:
                                        %s

                                        Código generado:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        ),
                        new PipelineStep(
                                "review-code",
                                "code-reviewer",
                                "Code review",
                                ctx -> """
                                        Especificación original:
                                        %s

                                        Código generado:
                                        %s

                                        Tests generados:
                                        %s
                                        """.formatted(
                                        ctx.originalInput(),
                                        ctx.outputOf("generate-code").orElse(""),
                                        ctx.previousOutput()
                                )
                        )
                )
        );
        return of(List.of(codeDevPipeline));
    }

    public List<PipelineDefinition> all() {
        return definitions;
    }

    public Optional<PipelineDefinition> findById(String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return definitions.stream()
                .filter(definition -> definition.id().equals(id))
                .findFirst();
    }
}
