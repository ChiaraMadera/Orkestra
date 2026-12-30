package org.example.ui;

import org.example.agents.AgentDefinition;
import org.example.agents.AgentRegistry;
import org.example.client.LlmClient;
import org.example.client.LlmClientException;
import org.example.client.LlmRequest;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.PrintStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertTrue;

class ConsoleTest {

    private static String run(String input, LlmClient client) {
        ByteArrayInputStream in = new ByteArrayInputStream(input.getBytes(StandardCharsets.UTF_8));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        new Console(client, in, new PrintStream(out, true, StandardCharsets.UTF_8)).menu();
        return out.toString(StandardCharsets.UTF_8);
    }

    @Test
    void opcionInvalidaMuestraError() {
        LlmClient client = prompt -> "ok";
        String output = run("99\n0\n", client);
        assertTrue(output.contains("Invalid option"));
    }

    @Test
    void entradaNoNumericaMuestraError() {
        LlmClient client = prompt -> "ok";
        String output = run("abc\n0\n", client);
        assertTrue(output.contains("must enter a valid number"));
    }

    @Test
    void entradaVaciaMuestraError() {
        LlmClient client = prompt -> "ok";
        // option 1 then empty line
        String output = run("1\n\n0\n", client);
        assertTrue(output.contains("Input must not be empty"));
    }

    @Test
    void ejecutaAgenteYmuestraResultado() {
        LlmClient client = prompt -> "model response";
        String output = run("1\nhello\n0\n", client);
        assertTrue(output.contains("model response"));
    }

    @Test
    void fallaDelClienteSeMuestra() {
        LlmClient client = prompt -> { throw new LlmClientException("boom"); };
        String output = run("1\nhello\n0\n", client);
        assertTrue(output.contains("Error: boom"));
    }

    @Test
    void salirTermina() {
        LlmClient client = prompt -> "ok";
        String output = run("0\n", client);
        assertTrue(output.toLowerCase().contains("exiting"));
    }

    @Test
    void usaRegistroDeAgentesInyectado() {
        AgentRegistry custom = AgentRegistry.of(List.of(
                AgentDefinition.fromPrompt("custom", "Agente Custom", "Texto:", text -> "CUSTOM:" + text)
        ));
        ByteArrayInputStream in = new ByteArrayInputStream("1\nhola\n0\n".getBytes(StandardCharsets.UTF_8));
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        new Console(prompt -> "eco:" + prompt, custom, in, new PrintStream(out, true, StandardCharsets.UTF_8)).menu();

        String output = out.toString(StandardCharsets.UTF_8);
        assertTrue(output.contains("1- Agente Custom"));
        assertTrue(output.contains("eco:CUSTOM:hola"));
    }

    @Test
    void consolaUsaStreamingParaEntregarFragmentos() {
        LlmClient streamingClient = new LlmClient() {
            @Override
            public String generate(String prompt) {
                throw new AssertionError("La consola debía usar streaming");
            }

            @Override
            public String generateStreaming(LlmRequest request, Consumer<String> onChunk) {
                onChunk.accept("parte1-");
                onChunk.accept("parte2");
                return "parte1-parte2";
            }
        };

        String output = run("1\nhola\n0\n", streamingClient);
        assertTrue(output.contains("parte1-parte2"));
    }
}