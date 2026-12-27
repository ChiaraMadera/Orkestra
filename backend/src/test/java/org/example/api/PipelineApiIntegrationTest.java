package org.example.api;

import jakarta.persistence.EntityManagerFactory;
import org.example.api.persistence.RunHistoryService;
import org.example.client.LlmClient;
import org.example.client.LlmRequest;
import org.example.pipeline.ExecutionStatus;
import org.example.pipeline.PipelineResult;
import org.example.pipeline.StepResult;
import org.hibernate.SessionFactory;
import org.hibernate.stat.Statistics;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PipelineApiIntegrationTest {

    @TestConfiguration
    static class StubLlmConfig {
        @Bean
        @Primary
        LlmClient stubLlmClient() {
            AtomicInteger stepCounter = new AtomicInteger();
            return new LlmClient() {
                @Override
                public String generate(String prompt) {
                    return "stub-response";
                }

                @Override
                public String generateStreaming(LlmRequest request, Consumer<String> onChunk) {
                    int n = (stepCounter.getAndIncrement() % 3) + 1;
                    String text = switch (n) {
                        case 1 -> "public class Sum { int add(int a, int b) { return a + b; } }";
                        case 2 -> "@Test void addsNumbers() { assertEquals(3, new Sum().add(1, 2)); }";
                        default -> "- OK: código claro y bien testeado";
                    };
                    onChunk.accept(text);
                    return text;
                }

                @Override
                public String defaultModel() {
                    return "llama3.2:3b";
                }

                @Override
                public List<String> listModels() {
                    return List.of("llama3.2:3b", "qwen2.5-coder:7b");
                }
            };
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private RunHistoryService runHistoryService;

    @Autowired
    private EntityManagerFactory entityManagerFactory;

    @Test
    void listaAgentesPipelinesYModelos() throws Exception {
        mockMvc.perform(get("/api/agents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(4)))
                .andExpect(jsonPath("$[0].id", is("code-generator")));

        mockMvc.perform(get("/api/pipelines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id", is("code-dev-pipeline")))
                .andExpect(jsonPath("$[0].steps", hasSize(3)));

        mockMvc.perform(get("/api/models"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultModel", is("llama3.2:3b")))
                .andExpect(jsonPath("$.models", hasSize(2)));
    }

    @Test
    void ejecutaPipelinePorSseYPersisteHistorialConMetricas() throws Exception {
        MvcResult asyncResult = mockMvc.perform(post("/api/pipelines/code-dev-pipeline/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"input": "Crea una clase Sum", "model": "qwen2.5-coder:7b"}
                                """))
                .andExpect(request().asyncStarted())
                .andReturn();

        asyncResult.getAsyncResult(5_000);
        MvcResult completed = mockMvc.perform(asyncDispatch(asyncResult))
                .andExpect(status().isOk())
                .andReturn();

        String sseBody = completed.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(sseBody.contains("event:step_started"), "Debe emitir step_started: " + sseBody);
        assertTrue(sseBody.contains("event:step_chunk"), "Debe emitir step_chunk: " + sseBody);
        assertTrue(sseBody.contains("event:step_completed"), "Debe emitir step_completed: " + sseBody);
        assertTrue(sseBody.contains("event:pipeline_completed"), "Debe emitir pipeline_completed: " + sseBody);
        assertTrue(sseBody.contains("event:run_saved"), "Debe emitir run_saved: " + sseBody);

        // Verifica que la corrida quedó persistida en el historial y detalle por ID
        MvcResult listResult = mockMvc.perform(get("/api/runs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(1))))
                .andExpect(jsonPath("$[0].pipelineId", is("code-dev-pipeline")))
                .andExpect(jsonPath("$[0].model", is("qwen2.5-coder:7b")))
                .andExpect(jsonPath("$[0].status", is("COMPLETED")))
                .andExpect(jsonPath("$[0].stepCount", is(3)))
                .andExpect(jsonPath("$[0].totalDurationMs", greaterThanOrEqualTo(0)))
                .andExpect(jsonPath("$[0].pipelineName", notNullValue()))
                .andExpect(jsonPath("$[0].createdAt", notNullValue()))
                .andExpect(jsonPath("$[0].steps", hasSize(3)))
                .andExpect(jsonPath("$[0].steps[0].stepIndex", is(0)))
                .andExpect(jsonPath("$[0].steps[1].stepIndex", is(1)))
                .andExpect(jsonPath("$[0].steps[2].stepIndex", is(2)))
                .andExpect(jsonPath("$[0].steps[0].agentId", is("code-generator")))
                .andExpect(jsonPath("$[0].steps[1].agentId", is("test-generator")))
                .andExpect(jsonPath("$[0].steps[2].agentId", is("code-reviewer")))
                .andExpect(jsonPath("$[0].steps[*].displayName", everyItem(notNullValue())))
                .andExpect(jsonPath("$[0].steps[*].status", everyItem(is("COMPLETED"))))
                .andExpect(jsonPath("$[0].steps[*].durationMs", everyItem(greaterThanOrEqualTo(0))))
                .andReturn();

        String listJson = listResult.getResponse().getContentAsString(StandardCharsets.UTF_8);
        String runId = listJson.split("\"id\":\"")[1].split("\"")[0];

        mockMvc.perform(get("/api/runs/" + runId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(runId)))
                .andExpect(jsonPath("$.steps", hasSize(3)))
                .andExpect(jsonPath("$.steps[0].agentId", is("code-generator")))
                .andExpect(jsonPath("$.steps[1].agentId", is("test-generator")))
                .andExpect(jsonPath("$.steps[2].agentId", is("code-reviewer")))
                .andExpect(jsonPath("$.steps[0].output", notNullValue()))
                .andExpect(jsonPath("$.steps[0].model", is("qwen2.5-coder:7b")));
    }

    @Test
    void ejecutaAgenteIndividualPorSse() throws Exception {
        MvcResult asyncResult = mockMvc.perform(post("/api/agents/text-translator/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"input": "Hello world"}
                                """))
                .andExpect(request().asyncStarted())
                .andReturn();

        asyncResult.getAsyncResult(5_000);
        MvcResult completed = mockMvc.perform(asyncDispatch(asyncResult))
                .andExpect(status().isOk())
                .andReturn();

        String sseBody = completed.getResponse().getContentAsString(StandardCharsets.UTF_8);
        assertTrue(sseBody.contains("event:step_started"));
        assertTrue(sseBody.contains("event:pipeline_completed"));
        assertTrue(sseBody.contains("event:run_saved"));

        mockMvc.perform(get("/api/runs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].pipelineId", startsWith("agent:text-translator")))
                .andExpect(jsonPath("$[0].status", is("COMPLETED")))
                .andExpect(jsonPath("$[0].stepCount", is(1)))
                .andExpect(jsonPath("$[0].steps", hasSize(1)))
                .andExpect(jsonPath("$[0].steps[0].stepIndex", is(0)))
                .andExpect(jsonPath("$[0].steps[0].agentId", is("text-translator")))
                .andExpect(jsonPath("$[0].steps[0].status", is("COMPLETED")))
                .andExpect(jsonPath("$[0].steps[0].durationMs", greaterThanOrEqualTo(0)));
    }

    @Test
    void listaHistorialConDesglosePorPasoSinConsultasNMasUno() throws Exception {
        for (int i = 0; i < 4; i++) {
            runHistoryService.save(new PipelineResult(
                    "nplus1-pipeline-" + i,
                    "N+1 pipeline " + i,
                    "input " + i,
                    "llama3.2:3b",
                    List.of(
                            new StepResult("s1", "code-generator", "Generador", "llama3.2:3b", "out1", 100L + i, ExecutionStatus.COMPLETED, null),
                            new StepResult("s2", "code-reviewer", "Revisor", "llama3.2:3b", "", 7L, ExecutionStatus.FAILED, "boom")
                    ),
                    107L + i,
                    ExecutionStatus.FAILED,
                    "boom"
            ));
            Thread.sleep(5);
        }

        Statistics stats = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();
        try {
            mockMvc.perform(get("/api/runs"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(4))))
                    .andExpect(jsonPath("$[0].pipelineId", is("nplus1-pipeline-3")))
                    .andExpect(jsonPath("$[0].totalDurationMs", is(110)))
                    .andExpect(jsonPath("$[0].stepCount", is(2)))
                    .andExpect(jsonPath("$[0].steps[0].stepIndex", is(0)))
                    .andExpect(jsonPath("$[0].steps[0].durationMs", is(103)))
                    .andExpect(jsonPath("$[0].steps[0].status", is("COMPLETED")))
                    .andExpect(jsonPath("$[0].steps[1].stepIndex", is(1)))
                    .andExpect(jsonPath("$[0].steps[1].durationMs", is(7)))
                    .andExpect(jsonPath("$[0].steps[1].status", is("FAILED")))
                    .andExpect(jsonPath("$[1].pipelineId", is("nplus1-pipeline-2")))
                    .andExpect(jsonPath("$[3].pipelineId", is("nplus1-pipeline-0")));
            assertTrue(stats.getPrepareStatementCount() <= 2,
                    "GET /api/runs no debe hacer N+1 consultas: " + stats.getPrepareStatementCount());
        } finally {
            stats.setStatisticsEnabled(false);
        }
    }

    @Test
    void devuelve404ParaPipelineORunInexistenteY400ParaEntradaVacia() throws Exception {
        mockMvc.perform(post("/api/pipelines/no-existe/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"input": "hola"}
                                """))
                .andExpect(status().isNotFound());

        mockMvc.perform(post("/api/pipelines/code-dev-pipeline/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"input": "   "}
                                """))
                .andExpect(status().isBadRequest());

        mockMvc.perform(get("/api/runs/id-inexistente"))
                .andExpect(status().isNotFound());
    }
}
