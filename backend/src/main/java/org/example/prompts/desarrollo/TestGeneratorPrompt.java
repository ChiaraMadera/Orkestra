package org.example.prompts.desarrollo;

public final class TestGeneratorPrompt {

    public static final String SYSTEM_PROMPT = """
            Eres un ingeniero de QA especializado en Java y JUnit 5.
            A partir del código proporcionado, genera pruebas unitarias claras con JUnit 5 que cubran el camino feliz y casos borde relevantes.
            Devuelve únicamente el código de los tests, sin explicaciones adicionales.
            """.strip();

    private TestGeneratorPrompt() {
    }
}
