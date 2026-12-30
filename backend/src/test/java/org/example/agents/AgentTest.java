package org.example.agents;

import org.example.client.LlmClient;
import org.example.client.LlmRequest;
import org.example.prompts.desarrollo.GeneratorCodePrompt;
import org.example.prompts.texto.TranslatorTextPrompt;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

class AgentTest {

    private static LlmClient recordingClient(String expectedPromptContains, String response) {
        return prompt -> {
            if (!prompt.contains(expectedPromptContains)) {
                throw new AssertionError("El prompt no contiene: " + expectedPromptContains);
            }
            return response;
        };
    }

    @Test
    void generadorDelegaPromptYDevuelveRespuesta() {
        LlmClient client = recordingClient("Generate the code", "public class Foo {}");
        IAgent agent = new PromptAgent(client, GeneratorCodePrompt::build);

        assertEquals("public class Foo {}", agent.execute("create a Foo class"));
    }

    @Test
    void agenteConSystemPromptSeparaInstruccionesDeEntradaYModelo() {
        AtomicReference<LlmRequest> captured = new AtomicReference<>();
        LlmClient client = new LlmClient() {
            @Override
            public String generate(String prompt) {
                throw new AssertionError("Expected generate(LlmRequest) to be called");
            }

            @Override
            public String generate(LlmRequest request) {
                captured.set(request);
                return "public class Foo {}";
            }
        };

        IAgent agent = new PromptAgent(client, GeneratorCodePrompt.SYSTEM_PROMPT, 0.2);

        String result = agent.execute("create Foo", "qwen2.5-coder:7b");

        assertEquals("public class Foo {}", result);
        assertEquals("create Foo", captured.get().prompt());
        assertEquals(GeneratorCodePrompt.SYSTEM_PROMPT, captured.get().systemPrompt());
        assertEquals("qwen2.5-coder:7b", captured.get().model());
        assertEquals(0.2, captured.get().temperature());
    }

    @Test
    void traductorDelegaPromptYDevuelveRespuesta() {
        LlmClient client = recordingClient("Translate", "Hola mundo");
        IAgent agent = new PromptAgent(client, TranslatorTextPrompt::build);

        assertEquals("Hola mundo", agent.execute("Hello world"));
    }

    @Test
    void executeStreamingDelegaEnClienteYEntregaChunks() {
        LlmClient streamingClient = new LlmClient() {
            @Override
            public String generate(String prompt) {
                throw new AssertionError("Should not call generate()");
            }

            @Override
            public String generateStreaming(String prompt, Consumer<String> onChunk) {
                if (!prompt.contains("Translate")) {
                    throw new AssertionError("Unexpected prompt: " + prompt);
                }
                onChunk.accept("Hola ");
                onChunk.accept("mundo");
                return "Hola mundo";
            }
        };

        IAgent agent = new PromptAgent(streamingClient, TranslatorTextPrompt::build);
        List<String> chunks = new ArrayList<>();

        String result = agent.executeStreaming("Hello world", chunks::add);

        assertEquals("Hola mundo", result);
        assertEquals(List.of("Hola ", "mundo"), chunks);
    }

    @Test
    void agenteRechazaEntradaVaciaONull() {
        IAgent agent = new PromptAgent(prompt -> "ok", GeneratorCodePrompt::build);

        assertThrows(IllegalArgumentException.class, () -> agent.execute(null));
        assertThrows(IllegalArgumentException.class, () -> agent.execute("   "));
        assertThrows(IllegalArgumentException.class, () -> agent.executeStreaming(null, c -> {}));
        assertThrows(IllegalArgumentException.class, () -> agent.executeStreaming("  ", c -> {}));
    }

    @Test
    void agentePropagaFallaDelCliente() {
        LlmClient client = prompt -> { throw new RuntimeException("boom"); };
        IAgent agent = new PromptAgent(client, GeneratorCodePrompt::build);

        assertThrows(RuntimeException.class, () -> agent.execute("x"));
    }

    @Test
    void agenteRechazaDependenciasNull() {
        assertThrows(NullPointerException.class, () -> new PromptAgent(null, GeneratorCodePrompt::build));
        assertThrows(NullPointerException.class, () -> new PromptAgent(prompt -> "ok", null));
    }
}
