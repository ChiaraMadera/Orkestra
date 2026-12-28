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
     * Registro por defecto: desarrollo (Código -> Tests JUnit -> Code Review),
     * bug fix (Diagnóstico -> Corrección -> Test de regresión) e historias de usuario
     * (Historias con criterios -> Gherkin).
     */
    public static PipelineRegistry defaultRegistry() {
        PipelineDefinition codeDevPipeline = new PipelineDefinition(
                "code-dev-pipeline",
                "Código → Tests → Review",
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
        PipelineDefinition bugfixPipeline = new PipelineDefinition(
                "bugfix-pipeline",
                "Diagnóstico → Corrección → Test de regresión",
                "Diagnostica un bug a partir del código y su stack trace, lo corrige y genera un test JUnit 5 de regresión.",
                List.of(
                        new PipelineStep(
                                "diagnose-bug",
                                "bug-diagnoser",
                                "Diagnóstico",
                                PipelineContext::originalInput
                        ),
                        new PipelineStep(
                                "fix-bug",
                                "bug-fixer",
                                "Corrección",
                                ctx -> """
                                        Especificación original (código y error):
                                        %s

                                        Diagnóstico:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        ),
                        new PipelineStep(
                                "regression-test",
                                "test-generator",
                                "Test de regresión",
                                ctx -> """
                                        Genera un test JUnit 5 de regresión que reproduzca el bug original \
                                        (fallaría con el código original) y pase con la corrección.

                                        Especificación original (código y error):
                                        %s

                                        Código corregido:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        )
                )
        );
        PipelineDefinition userStoriesPipeline = new PipelineDefinition(
                "user-stories-pipeline",
                "Historias → Criterios → Gherkin",
                "Convierte un requisito en historias de usuario con criterios de aceptación y escenarios Gherkin.",
                List.of(
                        new PipelineStep(
                                "write-stories",
                                "story-writer",
                                "Historias y criterios",
                                PipelineContext::originalInput
                        ),
                        new PipelineStep(
                                "write-gherkin",
                                "gherkin-writer",
                                "Escenarios Gherkin",
                                ctx -> """
                                        Especificación original:
                                        %s

                                        Historias de usuario:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        )
                )
        );
        return of(List.of(codeDevPipeline, bugfixPipeline, userStoriesPipeline));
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
