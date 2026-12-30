package org.example.api;

import jakarta.persistence.EntityManagerFactory;
import com.jayway.jsonpath.JsonPath;
import org.example.api.persistence.PipelineRunEntity;
import org.example.api.persistence.PipelineRunRepository;
import org.example.api.persistence.RunHistoryService;
import org.example.api.persistence.StepRunEntity;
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
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.empty;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.greaterThanOrEqualTo;
import static org.hamcrest.Matchers.hasItems;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.hamcrest.MatcherAssert.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.request;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties =
        "spring.jpa.properties.hibernate.session_factory.statement_inspector=org.example.api.RecordingStatementInspector")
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

    @Autowired
    private PipelineRunRepository runRepository;

    @Test
    void listaAgentesPipelinesYModelos() throws Exception {
        mockMvc.perform(get("/api/agents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(8)))
                .andExpect(jsonPath("$[0].id", is("code-generator")));

        mockMvc.perform(get("/api/pipelines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].id", is("code-dev-pipeline")))
                .andExpect(jsonPath("$[0].steps", hasSize(3)));

        mockMvc.perform(get("/api/models"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.defaultModel", is("llama3.2:3b")))
                .andExpect(jsonPath("$.models", hasSize(2)));
    }

    @Test
    void catalogoListaPipelinesYAgentesDeBugfixEHistorias() throws Exception {
        mockMvc.perform(get("/api/agents"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", hasItems("bug-diagnoser", "bug-fixer", "story-writer", "gherkin-writer")));

        String bugfix = "$[?(@.id == 'bugfix-pipeline')]";
        String stories = "$[?(@.id == 'user-stories-pipeline')]";
        mockMvc.perform(get("/api/pipelines"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].id", contains("code-dev-pipeline", "bugfix-pipeline", "user-stories-pipeline")))
                .andExpect(jsonPath(bugfix + ".displayName", contains("Diagnose → Fix → Regression test")))
                .andExpect(jsonPath(bugfix + ".steps[*].agentId", contains("bug-diagnoser", "bug-fixer", "test-generator")))
                .andExpect(jsonPath(stories + ".displayName", contains("Stories → Criteria → Gherkin")))
                .andExpect(jsonPath(stories + ".steps[*].agentId", contains("story-writer", "gherkin-writer")));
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
    void listaHistorialConLimiteDevuelveSoloLasMasRecientesConSusPasos() throws Exception {
        Instant base = Instant.parse("2999-01-01T00:00:00Z");
        List<String> ids = List.of("limit-run-0", "limit-run-1", "limit-run-2");
        try {
            for (int i = 0; i < 3; i++) {
                PipelineRunEntity run = new PipelineRunEntity(
                        ids.get(i), "limit-pipeline", "Limit pipeline", "input", "llama3.2:3b",
                        ExecutionStatus.COMPLETED, 10L + i, null, base.plusSeconds(i));
                run.addStep(new StepRunEntity(0, "s1", "code-generator", "Generador", "llama3.2:3b", "out", 5L, ExecutionStatus.COMPLETED, null));
                run.addStep(new StepRunEntity(1, "s2", "code-reviewer", "Revisor", "llama3.2:3b", "out", 6L, ExecutionStatus.COMPLETED, null));
                runRepository.save(run);
            }

            mockMvc.perform(get("/api/runs").param("limit", "2"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(2)))
                    .andExpect(jsonPath("$[0].id", is("limit-run-2")))
                    .andExpect(jsonPath("$[1].id", is("limit-run-1")))
                    .andExpect(jsonPath("$[0].steps[*].stepIndex", contains(0, 1)))
                    .andExpect(jsonPath("$[1].steps[*].stepIndex", contains(0, 1)));

            mockMvc.perform(get("/api/runs"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[0].id", is("limit-run-2")));
        } finally {
            runRepository.deleteAllById(ids);
        }
    }

    @Test
    void listaHistorialRechazaLimiteFueraDeRangoONoNumerico() throws Exception {
        for (String invalid : List.of("0", "-1", "1001", "abc")) {
            mockMvc.perform(get("/api/runs").param("limit", invalid))
                    .andExpect(status().isBadRequest());
        }
        mockMvc.perform(get("/api/runs").param("limit", "1000")).andExpect(status().isOk());
        mockMvc.perform(get("/api/runs").param("limit", "1")).andExpect(status().isOk());
    }

    @Test
    void listaHistorialConDesglosePorPasoSinConsultasNMasUno() throws Exception {
        // createdAt explícitos (en el pasado) para un orden determinista sin depender del reloj.
        Instant base = Instant.parse("2000-01-01T00:00:00Z");
        for (int i = 0; i < 4; i++) {
            PipelineRunEntity run = new PipelineRunEntity(
                    "nplus1-run-" + i,
                    "nplus1-pipeline-" + i,
                    "N+1 pipeline " + i,
                    "input " + i,
                    "llama3.2:3b",
                    ExecutionStatus.FAILED,
                    107L + i,
                    "boom",
                    base.plusSeconds(i));
            run.addStep(new StepRunEntity(0, "s1", "code-generator", "Generador", "llama3.2:3b", "out1", 100L + i, ExecutionStatus.COMPLETED, null));
            run.addStep(new StepRunEntity(1, "s2", "code-reviewer", "Revisor", "llama3.2:3b", "", 7L, ExecutionStatus.FAILED, "boom"));
            runRepository.save(run);
        }

        Statistics stats = entityManagerFactory.unwrap(SessionFactory.class).getStatistics();
        stats.setStatisticsEnabled(true);
        stats.clear();
        RecordingStatementInspector.clear();
        MvcResult result;
        try {
            result = mockMvc.perform(get("/api/runs"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$", hasSize(greaterThanOrEqualTo(4))))
                    .andExpect(jsonPath("$[?(@.id == 'nplus1-run-3')].totalDurationMs", contains(110)))
                    .andExpect(jsonPath("$[?(@.id == 'nplus1-run-3')].stepCount", contains(2)))
                    .andExpect(jsonPath("$[?(@.id == 'nplus1-run-3')].steps[*].stepIndex", contains(0, 1)))
                    .andExpect(jsonPath("$[?(@.id == 'nplus1-run-3')].steps[*].durationMs", contains(103, 7)))
                    .andExpect(jsonPath("$[?(@.id == 'nplus1-run-3')].steps[*].status", contains("COMPLETED", "FAILED")))
                    .andExpect(jsonPath("$[?(@.id == 'nplus1-run-0')].steps[*].durationMs", contains(100, 7)))
                    .andReturn();
        } finally {
            stats.setStatisticsEnabled(false);
        }

        assertTrue(stats.getPrepareStatementCount() <= 2,
                "GET /api/runs no debe hacer N+1 consultas: " + stats.getPrepareStatementCount());
        List<String> selects = RecordingStatementInspector.statements().stream()
                .filter(sql -> sql.trim().toLowerCase().startsWith("select"))
                .toList();
        assertEquals(2, selects.size(), "Se esperaban 2 SELECT: " + selects);
        for (String sql : selects) {
            // Binds constantes (límite de página y cota createdAt): no crecen con el historial.
            long binds = sql.chars().filter(c -> c == '?').count();
            assertTrue(binds <= 2, "Los binds de la consulta del historial deben ser constantes (<= 2): " + sql);
        }

        // Orden relativo más reciente primero, sin depender de índices absolutos.
        List<String> ids = JsonPath.read(result.getResponse().getContentAsString(StandardCharsets.UTF_8), "$[*].id");
        assertTrue(ids.indexOf("nplus1-run-3") < ids.indexOf("nplus1-run-2"), "orden: " + ids);
        assertTrue(ids.indexOf("nplus1-run-2") < ids.indexOf("nplus1-run-1"), "orden: " + ids);
        assertTrue(ids.indexOf("nplus1-run-1") < ids.indexOf("nplus1-run-0"), "orden: " + ids);
        assertTrue(ids.indexOf("nplus1-run-0") >= 0, "orden: " + ids);
    }

    @Test
    void resumenCubreCorridaSinPasosConModeloNuloYCorridaCancelada() throws Exception {
        String emptyId = runHistoryService.save(new PipelineResult(
                "regression-empty", "Sin pasos", "input", null, List.of(), 0L, ExecutionStatus.FAILED, "falló antes de empezar"));
        String cancelledId = runHistoryService.save(new PipelineResult(
                "regression-cancelled", "Cancelada", "input", "llama3.2:3b",
                List.of(
                        new StepResult("s1", "code-generator", "Generador", "llama3.2:3b", "salida", 12L, ExecutionStatus.COMPLETED, null),
                        new StepResult("s2", "code-reviewer", "Revisor", "llama3.2:3b", null, 3L, ExecutionStatus.CANCELLED, "cancelado")
                ),
                15L, ExecutionStatus.CANCELLED, "cancelado"));

        String emptyRun = "$[?(@.id == '" + emptyId + "')]";
        String cancelledRun = "$[?(@.id == '" + cancelledId + "')]";
        MvcResult result = mockMvc.perform(get("/api/runs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath(emptyRun + ".status", contains("FAILED")))
                .andExpect(jsonPath(emptyRun + ".stepCount", contains(0)))
                .andExpect(jsonPath(emptyRun + ".model", contains("")))
                .andExpect(jsonPath(cancelledRun + ".status", contains("CANCELLED")))
                .andExpect(jsonPath(cancelledRun + ".stepCount", contains(2)))
                .andExpect(jsonPath(cancelledRun + ".steps[*].stepIndex", contains(0, 1)))
                .andExpect(jsonPath(cancelledRun + ".steps[*].status", contains("COMPLETED", "CANCELLED")))
                .andReturn();

        String json = result.getResponse().getContentAsString(StandardCharsets.UTF_8);
        List<List<Object>> emptySteps = JsonPath.read(json, emptyRun + ".steps");
        assertEquals(1, emptySteps.size());
        assertThat(emptySteps.get(0), empty());

        List<List<Map<String, Object>>> cancelledSteps = JsonPath.read(json, cancelledRun + ".steps");
        assertEquals(1, cancelledSteps.size());
        assertEquals(2, cancelledSteps.get(0).size());
        for (Map<String, Object> step : cancelledSteps.get(0)) {
            assertFalse(step.containsKey("output"), "El resumen no debe incluir output: " + step);
            assertFalse(step.containsKey("errorMessage"), "El resumen no debe incluir errorMessage: " + step);
        }
    }

    @Test
    void detalleDevuelvePasosLazyConSalidaErrorYModelo() throws Exception {
        String runId = runHistoryService.save(new PipelineResult(
                "regression-detail", "Detalle", "input", "qwen2.5-coder:7b",
                List.of(
                        new StepResult("s1", "code-generator", "Generador", "qwen2.5-coder:7b", "class A {}", 20L, ExecutionStatus.COMPLETED, null),
                        new StepResult("s2", "code-reviewer", "Revisor", "llama3.2:3b", "parcial", 4L, ExecutionStatus.FAILED, "timeout")
                ),
                24L, ExecutionStatus.FAILED, "timeout"));

        mockMvc.perform(get("/api/runs/" + runId))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id", is(runId)))
                .andExpect(jsonPath("$.steps", hasSize(2)))
                .andExpect(jsonPath("$.steps[0].stepIndex", is(0)))
                .andExpect(jsonPath("$.steps[0].output", is("class A {}")))
                .andExpect(jsonPath("$.steps[0].model", is("qwen2.5-coder:7b")))
                .andExpect(jsonPath("$.steps[1].stepIndex", is(1)))
                .andExpect(jsonPath("$.steps[1].output", is("parcial")))
                .andExpect(jsonPath("$.steps[1].errorMessage", is("timeout")))
                .andExpect(jsonPath("$.steps[1].model", is("llama3.2:3b")))
                .andExpect(jsonPath("$.steps[1].status", is("FAILED")));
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

    @Test
    void rechazaEntradaOModeloDemasiadoLargosSinTocarElHistorial() throws Exception {
        long runsBefore = runRepository.count();

        mockMvc.perform(post("/api/pipelines/code-dev-pipeline/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"input\": \"" + "a".repeat(20_001) + "\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/pipelines/code-dev-pipeline/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"input\": \"hola\", \"model\": \"" + "m".repeat(201) + "\"}"))
                .andExpect(status().isBadRequest());

        mockMvc.perform(post("/api/agents/test-generator/stream")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"input\": \"" + "a".repeat(20_001) + "\"}"))
                .andExpect(status().isBadRequest());

        org.junit.jupiter.api.Assertions.assertEquals(runsBefore, runRepository.count());
    }
}
