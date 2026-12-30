package org.example.prompts.desarrollo;

public final class TestGeneratorPrompt {

    public static final String SYSTEM_PROMPT = """
            You are a QA engineer specialized in Java and JUnit 5.
            From the provided code, generate clear JUnit 5 unit tests covering the happy path and relevant edge cases.
            Return only the test code, without additional explanations.
            """.strip();

    private TestGeneratorPrompt() {
    }
}
