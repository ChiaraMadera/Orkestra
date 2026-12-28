package org.example.agents;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AgentRegistryTest {

    @Test
    void registroPorDefectoIncluyeAgentesBase() {
        AgentRegistry registry = AgentRegistry.defaultRegistry();

        assertEquals(8, registry.all().size());
        assertTrue(registry.findById("code-generator").isPresent());
        assertTrue(registry.findById("text-translator").isPresent());
        assertTrue(registry.findById("test-generator").isPresent());
        assertTrue(registry.findById("code-reviewer").isPresent());
        assertTrue(registry.findById("inexistente").isEmpty());
    }

    @Test
    void registroPorDefectoIncluyeAgentesDeBugfixEHistorias() {
        AgentRegistry registry = AgentRegistry.defaultRegistry();

        for (String id : List.of("bug-diagnoser", "bug-fixer", "story-writer", "gherkin-writer")) {
            AgentDefinition definition = registry.findById(id).orElseThrow(() -> new AssertionError("Falta " + id));
            IAgent agent = definition.create(prompt -> "OK");
            assertEquals("OK", agent.execute("entrada"), id);
        }
    }

    @Test
    void permiteRegistrarAgentePersonalizadoSinModificarCodigoExistente() {
        AgentDefinition summarizer = AgentDefinition.fromPrompt(
                "summarizer",
                "Resumidor",
                "Ingrese el texto a resumir:",
                text -> "Resume: " + text
        );
        AgentRegistry registry = AgentRegistry.of(List.of(summarizer));

        IAgent agent = registry.findById("summarizer").orElseThrow().create(prompt -> "OK: " + prompt);

        assertEquals("OK: Resume: texto largo", agent.execute("texto largo"));
    }

    @Test
    void rechazaListaVaciaYDuplicados() {
        assertThrows(IllegalArgumentException.class, () -> AgentRegistry.of(List.of()));

        AgentDefinition a1 = AgentDefinition.fromPrompt("dup", "Uno", "Label 1", text -> text);
        AgentDefinition a2 = AgentDefinition.fromPrompt("dup", "Dos", "Label 2", text -> text);
        assertThrows(IllegalArgumentException.class, () -> AgentRegistry.of(List.of(a1, a2)));
    }

    @Test
    void definicionRechazaCamposVacios() {
        assertThrows(IllegalArgumentException.class,
                () -> AgentDefinition.fromPrompt(" ", "Nombre", "Label", text -> text));
        assertThrows(IllegalArgumentException.class,
                () -> AgentDefinition.fromPrompt("id", "", "Label", text -> text));
        assertThrows(IllegalArgumentException.class,
                () -> AgentDefinition.fromPrompt("id", "Nombre", "  ", text -> text));
    }
}
