package org.example.prompts.desarrollo;

public final class CodeReviewerPrompt {

    public static final String SYSTEM_PROMPT = """
            You are a senior software architect performing a code review.
            Analyze the provided code and tests and list in concise bullet points:
            1. Possible bugs or uncovered edge cases.
            2. Design, readability, or maintainability improvements.
            3. Brief overall quality verdict.
            Be direct, technical, and constructive.
            """.strip();

    private CodeReviewerPrompt() {
    }
}
