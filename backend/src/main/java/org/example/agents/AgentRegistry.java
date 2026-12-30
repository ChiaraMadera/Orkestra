package org.example.agents;

import org.example.prompts.bugfix.BugDiagnoserPrompt;
import org.example.prompts.bugfix.BugFixerPrompt;
import org.example.prompts.desarrollo.CodeReviewerPrompt;
import org.example.prompts.desarrollo.GeneratorCodePrompt;
import org.example.prompts.desarrollo.TestGeneratorPrompt;
import org.example.prompts.historias.GherkinWriterPrompt;
import org.example.prompts.historias.StoryWriterPrompt;
import org.example.prompts.texto.TranslatorTextPrompt;

import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Registro extensible e inmutable de {@link AgentDefinition}.
 *
 * <p>Permite inyectar conjuntos personalizados de agentes (en producción o en tests)
 * sin modificar un {@code enum} ni acoplar las interfaces a implementaciones concretas.
 */
public final class AgentRegistry {

    private final List<AgentDefinition> definitions;

    private AgentRegistry(List<AgentDefinition> definitions) {
        Objects.requireNonNull(definitions, "definitions");
        if (definitions.isEmpty()) {
            throw new IllegalArgumentException("Registry must contain at least one agent");
        }
        Set<String> seenIds = new HashSet<>();
        for (AgentDefinition definition : definitions) {
            Objects.requireNonNull(definition, "definition");
            if (!seenIds.add(definition.id())) {
                throw new IllegalArgumentException("Duplicate agent ID: " + definition.id());
            }
        }
        this.definitions = List.copyOf(definitions);
    }

    /**
     * Creates a registry with the provided list of agents.
     */
    public static AgentRegistry of(List<AgentDefinition> definitions) {
        return new AgentRegistry(definitions);
    }

    /**
     * Default application registry.
     */
    public static AgentRegistry defaultRegistry() {
        return of(List.of(
                AgentDefinition.fromSystemPrompt(
                        "code-generator",
                        "Code Generator",
                        "Enter the code specifications:",
                        GeneratorCodePrompt.SYSTEM_PROMPT,
                        0.2),
                AgentDefinition.fromSystemPrompt(
                        "text-translator",
                        "Spanish Text Translator",
                        "Enter the text to translate:",
                        TranslatorTextPrompt.SYSTEM_PROMPT,
                        0.3),
                AgentDefinition.fromSystemPrompt(
                        "test-generator",
                        "JUnit Test Generator",
                        "Enter the code to generate tests for:",
                        TestGeneratorPrompt.SYSTEM_PROMPT,
                        0.2),
                AgentDefinition.fromSystemPrompt(
                        "code-reviewer",
                        "Code Reviewer",
                        "Enter the code to review:",
                        CodeReviewerPrompt.SYSTEM_PROMPT,
                        0.3),
                AgentDefinition.fromSystemPrompt(
                        "bug-diagnoser",
                        "Bug Diagnoser",
                        "Enter the code and error or stack trace:",
                        BugDiagnoserPrompt.SYSTEM_PROMPT,
                        0.2),
                AgentDefinition.fromSystemPrompt(
                        "bug-fixer",
                        "Bug Fixer",
                        "Enter the code with the error and its diagnosis:",
                        BugFixerPrompt.SYSTEM_PROMPT,
                        0.2),
                AgentDefinition.fromSystemPrompt(
                        "story-writer",
                        "User Story Writer",
                        "Enter the requirement:",
                        StoryWriterPrompt.SYSTEM_PROMPT,
                        0.4),
                AgentDefinition.fromSystemPrompt(
                        "gherkin-writer",
                        "Gherkin Scenario Writer",
                        "Enter the requirement and its user stories:",
                        GherkinWriterPrompt.SYSTEM_PROMPT,
                        0.2)
        ));
    }

    /** Lista inmutable de todos los agentes registrados. */
    public List<AgentDefinition> all() {
        return definitions;
    }

    /** Busca un agente por su identificador único. */
    public Optional<AgentDefinition> findById(String id) {
        if (id == null || id.isBlank()) {
            return Optional.empty();
        }
        return definitions.stream()
                .filter(definition -> definition.id().equals(id))
                .findFirst();
    }
}
