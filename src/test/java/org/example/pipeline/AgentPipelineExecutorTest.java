package org.example.pipeline;

import org.example.agents.AgentDefinition;
import org.example.agents.AgentRegistry;
import org.example.client.LlmClient;
import org.example.client.LlmClientException;
import org.example.client.LlmRequest;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class AgentPipelineExecutorTest {

    @Test
    void ejecutaPasosEncadenadosPasandoSalidasYEmiteEventosEnOrden() {
        List<LlmRequest> capturedRequests = new ArrayList<>();
        LlmClient stubClient = new LlmClient() {
            @Override
            public String generate(String prompt) {
                throw new AssertionError("Debía usar generateStreaming");
            }

            @Override
            public String generateStreaming(LlmRequest request, Consumer<String> onChunk) {
                capturedRequests.add(request);
                int call = capturedRequests.size();
                if (call == 1) {
                    onChunk.accept("class Calc { ");
                    onChunk.accept("int sum(int a, int b) { return a + b; } }");
                    return "class Calc { int sum(int a, int b) { return a + b; } }";
                }
                if (call == 2) {
                    onChunk.accept("@Test void sums() {}");
                    return "@Test void sums() {}";
                }
                onChunk.accept("- OK: código limpio");
                return "- OK: código limpio";
            }

            @Override
            public String defaultModel() {
                return "llama3.2:3b";
            }
        };

        AgentRegistry registry = AgentRegistry.defaultRegistry();
        PipelineDefinition pipeline = PipelineRegistry.defaultRegistry()
                .findById("code-dev-pipeline")
                .orElseThrow();
        AgentPipelineExecutor executor = new AgentPipelineExecutor(stubClient, registry);

        List<PipelineEvent> events = new ArrayList<>();
        PipelineResult result = executor.execute(pipeline, "Crea una clase Calc con suma", "qwen2.5-coder:7b", events::add, () -> false);

        assertEquals(ExecutionStatus.COMPLETED, result.status());
        assertEquals("code-dev-pipeline", result.pipelineId());
        assertEquals("qwen2.5-coder:7b", result.model());
        assertEquals(3, result.steps().size());
        assertTrue(result.totalDurationMs() >= 0);

        // Verifica encadenamiento de salidas entre pasos
        assertEquals(3, capturedRequests.size());
        assertTrue(capturedRequests.get(0).prompt().contains("Crea una clase Calc con suma"));
        assertTrue(capturedRequests.get(1).prompt().contains("class Calc"));
        assertTrue(capturedRequests.get(2).prompt().contains("class Calc"));
        assertTrue(capturedRequests.get(2).prompt().contains("@Test void sums() {}"));
        assertEquals("qwen2.5-coder:7b", capturedRequests.get(0).model());

        // Verifica métricas por paso
        assertEquals("generate-code", result.steps().get(0).stepId());
        assertEquals(ExecutionStatus.COMPLETED, result.steps().get(0).status());
        assertEquals("qwen2.5-coder:7b", result.steps().get(0).model());
        assertTrue(result.steps().get(0).durationMs() >= 0);

        // Verifica eventos emitidos
        assertInstanceOf(PipelineEvent.StepStarted.class, events.get(0));
        assertTrue(events.stream().anyMatch(e -> e instanceof PipelineEvent.StepChunk c && c.chunk().equals("class Calc { ")));
        assertEquals(3, events.stream().filter(e -> e instanceof PipelineEvent.StepCompleted).count());
        assertInstanceOf(PipelineEvent.PipelineCompleted.class, events.get(events.size() - 1));
    }

    @Test
    void detienePipelineYReportaErrorCuandoFallaUnPaso() {
        AtomicInteger calls = new AtomicInteger();
        LlmClient failingOnSecond = new LlmClient() {
            @Override
            public String generate(String prompt) {
                throw new AssertionError("Debía usar generateStreaming");
            }

            @Override
            public String generateStreaming(LlmRequest request, Consumer<String> onChunk) {
                if (calls.incrementAndGet() == 1) {
                    onChunk.accept("codigo");
                    return "codigo";
                }
                throw new LlmClientException("Ollama timeout");
            }

            @Override
            public String defaultModel() {
                return "llama3.2:3b";
            }
        };

        AgentPipelineExecutor executor = new AgentPipelineExecutor(failingOnSecond, AgentRegistry.defaultRegistry());
        PipelineDefinition pipeline = PipelineRegistry.defaultRegistry().findById("code-dev-pipeline").orElseThrow();

        List<PipelineEvent> events = new ArrayList<>();
        PipelineResult result = executor.execute(pipeline, "Haz un servicio", null, events::add, () -> false);

        assertEquals(ExecutionStatus.FAILED, result.status());
        assertEquals("llama3.2:3b", result.model());
        assertEquals(2, calls.get());
        assertEquals(2, result.steps().size());
        assertEquals(ExecutionStatus.COMPLETED, result.steps().get(0).status());
        assertEquals(ExecutionStatus.FAILED, result.steps().get(1).status());
        assertNotNull(result.steps().get(1).errorMessage());
        assertTrue(result.steps().get(1).errorMessage().contains("Ollama timeout"));
        assertTrue(events.stream().anyMatch(e -> e instanceof PipelineEvent.StepFailed));
        assertInstanceOf(PipelineEvent.PipelineFailed.class, events.get(events.size() - 1));
    }

    @Test
    void respetaCancelacionEntrePasos() {
        AtomicBoolean cancelled = new AtomicBoolean(false);
        AtomicInteger calls = new AtomicInteger();
        LlmClient client = new LlmClient() {
            @Override
            public String generate(String prompt) {
                throw new AssertionError("Debía usar generateStreaming");
            }

            @Override
            public String generateStreaming(LlmRequest request, Consumer<String> onChunk) {
                calls.incrementAndGet();
                onChunk.accept("paso 1 listo");
                cancelled.set(true);
                return "paso 1 listo";
            }
        };

        AgentPipelineExecutor executor = new AgentPipelineExecutor(client, AgentRegistry.defaultRegistry());
        PipelineDefinition pipeline = PipelineRegistry.defaultRegistry().findById("code-dev-pipeline").orElseThrow();

        List<PipelineEvent> events = new ArrayList<>();
        PipelineResult result = executor.execute(pipeline, "Entrada", null, events::add, cancelled::get);

        assertEquals(ExecutionStatus.CANCELLED, result.status());
        assertEquals(1, calls.get());
        assertEquals(1, result.steps().size());
        assertInstanceOf(PipelineEvent.PipelineCancelled.class, events.get(events.size() - 1));
    }

    @Test
    void rechazaEntradaVaciaONull() {
        AgentRegistry registry = AgentRegistry.of(List.of(
                AgentDefinition.fromPrompt("a1", "A1", "In:", text -> text)
        ));
        PipelineDefinition pipeline = new PipelineDefinition(
                "p1", "P1", "Desc", List.of(PipelineStep.of("s1", "a1", "Paso 1"))
        );
        AgentPipelineExecutor executor = new AgentPipelineExecutor(prompt -> "ok", registry);

        assertThrows(IllegalArgumentException.class, () -> executor.execute(pipeline, null, null, e -> {}, () -> false));
        assertThrows(IllegalArgumentException.class, () -> executor.execute(pipeline, "   ", null, e -> {}, () -> false));
    }
}
