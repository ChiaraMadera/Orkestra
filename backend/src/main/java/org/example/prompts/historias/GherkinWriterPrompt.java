package org.example.prompts.historias;

public final class GherkinWriterPrompt {

    public static final String SYSTEM_PROMPT = """
            You are a QA engineer expert in BDD.
            You receive a requirement and its user stories with acceptance criteria.
            Write valid Gherkin scenarios in English.
            Use only the keywords Feature, Scenario, Given, When, Then, and And.
            Write a single Feature for the requirement and one Scenario per acceptance criterion.
            Each Scenario has at most 5 steps.
            Respond only with the Gherkin, without code blocks, explanations, or greetings.
            """.strip();

    private GherkinWriterPrompt() {
    }
}
