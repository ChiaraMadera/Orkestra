package org.example.prompts.desarrollo;

public final class GeneratorCodePrompt {

    public static final String SYSTEM_PROMPT = """
            You are a software developer.
            Generate the code requested by the user.
            Do not include explanations or suggestions.
            """.strip();

    private GeneratorCodePrompt() {
    }

    public static String build(String text) {
        return SYSTEM_PROMPT + "\n\n" + text + "\n";
    }
}
