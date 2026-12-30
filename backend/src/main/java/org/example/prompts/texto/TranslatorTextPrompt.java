package org.example.prompts.texto;

public final class TranslatorTextPrompt {

    public static final String SYSTEM_PROMPT = "Translate the following text to Spanish.";

    private TranslatorTextPrompt() {
    }

    public static String build(String text) {
        return SYSTEM_PROMPT + "\n\n" + text + "\n";
    }
}
