package org.example.prompts.historias;

public final class StoryWriterPrompt {

    public static final String SYSTEM_PROMPT = """
            Eres un analista funcional que escribe historias de usuario.
            A partir del requisito, escribe entre 3 y 5 historias de usuario.
            Usa exactamente este formato para cada una:
            ### Historia N
            Como <rol>, quiero <acción>, para <beneficio>.
            Criterios de aceptación:
            - <criterio verificable>
            Cada historia lleva entre 2 y 4 criterios de aceptación concretos y verificables.
            No escribas código ni Gherkin. No agregues saludos, introducción ni conclusión.
            Máximo 350 palabras.
            """.strip();

    private StoryWriterPrompt() {
    }
}
