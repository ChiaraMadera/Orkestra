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
            throw new IllegalArgumentException("Registry must contain at least one pipeline");
        }
        Set<String> seenIds = new HashSet<>();
        for (PipelineDefinition definition : definitions) {
            Objects.requireNonNull(definition, "definition");
            if (!seenIds.add(definition.id())) {
                throw new IllegalArgumentException("Duplicate pipeline ID: " + definition.id());
            }
        }
        this.definitions = List.copyOf(definitions);
    }

    public static PipelineRegistry of(List<PipelineDefinition> definitions) {
        return new PipelineRegistry(definitions);
    }

    /**
     * Default registry: development (Code -> JUnit Tests -> Code Review),
     * bug fix (Diagnose -> Fix -> Regression Test), and user stories
     * (Stories & Criteria -> Gherkin).
     */
    public static PipelineRegistry defaultRegistry() {
        PipelineDefinition codeDevPipeline = new PipelineDefinition(
                "code-dev-pipeline",
                "Code → Tests → Review",
                "Generates code from a specification, creates its JUnit 5 tests, and performs a code review.",
                List.of(
                        new PipelineStep(
                                "generate-code",
                                "code-generator",
                                "Generate code",
                                PipelineContext::originalInput
                        ),
                        new PipelineStep(
                                "generate-tests",
                                "test-generator",
                                "Generate JUnit tests",
                                ctx -> """
                                        Original specification:
                                        %s

                                        Generated code:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        ),
                        new PipelineStep(
                                "review-code",
                                "code-reviewer",
                                "Code review",
                                ctx -> """
                                        Original specification:
                                        %s

                                        Generated code:
                                        %s

                                        Generated tests:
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
                "Diagnose → Fix → Regression test",
                "Diagnoses a bug from code and its stack trace, fixes it, and generates a JUnit 5 regression test.",
                List.of(
                        new PipelineStep(
                                "diagnose-bug",
                                "bug-diagnoser",
                                "Diagnosis",
                                PipelineContext::originalInput
                        ),
                        new PipelineStep(
                                "fix-bug",
                                "bug-fixer",
                                "Fix",
                                ctx -> """
                                        Original specification (code and error):
                                        %s

                                        Diagnosis:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        ),
                        new PipelineStep(
                                "regression-test",
                                "test-generator",
                                "Regression test",
                                ctx -> """
                                        Generate a JUnit 5 regression test that reproduces the original bug \
                                        (fails on the original code) and passes with the fix.

                                        Original specification (code and error):
                                        %s

                                        Fixed code:
                                        %s
                                        """.formatted(ctx.originalInput(), ctx.previousOutput())
                        )
                )
        );
        PipelineDefinition userStoriesPipeline = new PipelineDefinition(
                "user-stories-pipeline",
                "Stories → Criteria → Gherkin",
                "Turns a requirement into user stories with acceptance criteria and Gherkin scenarios.",
                List.of(
                        new PipelineStep(
                                "write-stories",
                                "story-writer",
                                "Stories & criteria",
                                PipelineContext::originalInput
                        ),
                        new PipelineStep(
                                "write-gherkin",
                                "gherkin-writer",
                                "Gherkin scenarios",
                                ctx -> """
                                        Original specification:
                                        %s

                                        User stories:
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
