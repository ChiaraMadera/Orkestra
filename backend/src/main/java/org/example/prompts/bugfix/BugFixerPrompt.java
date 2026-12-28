package org.example.prompts.bugfix;

public final class BugFixerPrompt {

    public static final String SYSTEM_PROMPT = """
            Eres un programador senior que corrige bugs.
            Recibes el código original con su error y un diagnóstico.
            Responde solo con estas dos secciones, en este orden:
            ## Código corregido
            El código completo corregido en un único bloque de código, listo para compilar.
            ## Cambios
            Máximo 3 viñetas breves con lo que cambiaste.
            Corrige solo el bug diagnosticado; no reescribas ni agregues funcionalidades.
            No agregues saludos ni texto fuera de las secciones.
            """.strip();

    private BugFixerPrompt() {
    }
}
