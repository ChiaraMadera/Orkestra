package org.example.api.seed;

import org.example.api.persistence.PipelineRunEntity;
import org.example.api.persistence.PipelineRunRepository;
import org.example.api.persistence.StepRunEntity;
import org.example.pipeline.ExecutionStatus;
import org.example.pipeline.PipelineDefinition;
import org.example.pipeline.PipelineRegistry;
import org.example.pipeline.PipelineStep;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.hamcrest.Matchers.startsWith;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:seed-runner-test;DB_CLOSE_DELAY=-1")
@AutoConfigureMockMvc
@ActiveProfiles("seed")
class DevSeedRunnerTest {

    @Autowired
    DevSeedRunner runner;
    @Autowired
    PipelineRunRepository repository;
    @Autowired
    MockMvc mockMvc;
    @Autowired
    TransactionTemplate tx;

    private List<PipelineRunEntity> runsWithSteps() {
        return tx.execute(s -> {
            List<PipelineRunEntity> runs = repository.findAll();
            runs.forEach(r -> r.getSteps().size());
            return runs;
        });
    }

    @Test
    void seedsOnceAndIsIdempotent() throws Exception {
        long before = repository.count();
        assertTrue(before >= 55 && before <= 65, "runs: " + before);
        // El runner ya se ejecutó al arrancar el contexto; repetirlo no inserta nada.
        assertEquals(0, runner.seed());
        runner.run();
        assertEquals(before, repository.count());
    }

    @Test
    void dataIsConsistent() {
        List<PipelineRunEntity> runs = runsWithSteps();
        PipelineRegistry registry = PipelineRegistry.defaultRegistry();
        assertTrue(runs.stream().allMatch(r -> r.getId().startsWith("seed-")));
        assertEquals(Set.of("code-dev-pipeline", "bugfix-pipeline", "user-stories-pipeline"),
                runs.stream().map(PipelineRunEntity::getPipelineId).collect(Collectors.toSet()));
        assertEquals(Set.of("qwen3:8b", "llama3.2:3b", "mistral:7b"),
                runs.stream().map(PipelineRunEntity::getModel).collect(Collectors.toSet()));

        for (PipelineRunEntity run : runs) {
            PipelineDefinition def = registry.findById(run.getPipelineId()).orElseThrow();
            List<StepRunEntity> steps = run.getSteps().stream()
                    .sorted(Comparator.comparingInt(StepRunEntity::getStepIndex)).toList();
            assertTrue(!steps.isEmpty() && steps.size() <= def.steps().size());
            long sum = 0;
            for (int i = 0; i < steps.size(); i++) {
                StepRunEntity s = steps.get(i);
                PipelineStep expected = def.steps().get(i);
                assertEquals(i, s.getStepIndex());
                assertEquals(expected.stepId(), s.getStepId());
                assertEquals(expected.agentId(), s.getAgentId());
                assertEquals(run.getModel(), s.getModel());
                assertTrue(s.getDurationMs() > 0);
                sum += s.getDurationMs();
                boolean last = i == steps.size() - 1;
                if (s.getStatus() != ExecutionStatus.COMPLETED) {
                    assertTrue(last, "un paso FAILED/CANCELLED debe terminar la corrida " + run.getId());
                }
            }
            assertEquals(sum, run.getTotalDurationMs(), run.getId());
            StepRunEntity last = steps.get(steps.size() - 1);
            if (last.getStatus() == ExecutionStatus.COMPLETED) {
                assertEquals(def.steps().size(), steps.size());
                assertEquals(ExecutionStatus.COMPLETED, run.getStatus());
            } else {
                assertEquals(last.getStatus(), run.getStatus());
            }
        }
        List<StepRunEntity> all = runs.stream().flatMap(r -> r.getSteps().stream()).toList();
        assertTrue(all.stream().anyMatch(s -> s.getStatus() == ExecutionStatus.FAILED));
        assertTrue(all.stream().anyMatch(s -> s.getStatus() == ExecutionStatus.CANCELLED));
        long failed = all.stream().filter(s -> s.getStatus() == ExecutionStatus.FAILED).count();
        assertTrue(failed * 100.0 / all.size() < 16, "failed ratio");

        Instant min = runs.stream().map(PipelineRunEntity::getCreatedAt).min(Comparator.naturalOrder()).orElseThrow();
        Instant max = runs.stream().map(PipelineRunEntity::getCreatedAt).max(Comparator.naturalOrder()).orElseThrow();
        assertTrue(Duration.between(min, max).toDays() >= 35, "span days");
    }

    @Test
    void qwenImprovesOverTimeAndIsSlowerThanLlama() {
        List<PipelineRunEntity> runs = runsWithSteps().stream()
                .sorted(Comparator.comparing(PipelineRunEntity::getCreatedAt)).toList();
        List<PipelineRunEntity> qwen = runs.stream().filter(r -> r.getModel().equals("qwen3:8b")
                && r.getStatus() == ExecutionStatus.COMPLETED && r.getPipelineId().equals("code-dev-pipeline")).toList();
        int half = qwen.size() / 2;
        double early = qwen.subList(0, half).stream().mapToLong(PipelineRunEntity::getTotalDurationMs).average().orElseThrow();
        double late = qwen.subList(half, qwen.size()).stream().mapToLong(PipelineRunEntity::getTotalDurationMs).average().orElseThrow();
        assertTrue(late < early, "late " + late + " early " + early);

        Map<String, Double> avgByModel = runs.stream().flatMap(r -> r.getSteps().stream())
                .filter(s -> s.getStatus() == ExecutionStatus.COMPLETED)
                .collect(Collectors.groupingBy(StepRunEntity::getModel, Collectors.averagingLong(StepRunEntity::getDurationMs)));
        assertTrue(avgByModel.get("llama3.2:3b") < avgByModel.get("mistral:7b"));
        assertTrue(avgByModel.get("mistral:7b") < avgByModel.get("qwen3:8b"));
    }

    @Test
    void apiReturnsRunsNewestFirstWithSteps() throws Exception {
        mockMvc.perform(get("/api/runs"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id", startsWith("seed-")))
                .andExpect(jsonPath("$[0].steps").isArray())
                .andExpect(jsonPath("$[0].steps[0].stepId").exists());
        String body = mockMvc.perform(get("/api/runs")).andReturn().getResponse().getContentAsString();
        List<String> dates = com.jayway.jsonpath.JsonPath.read(body, "$[*].createdAt");
        assertTrue(dates.size() >= 55);
        for (int i = 1; i < dates.size(); i++) {
            assertTrue(Instant.parse(dates.get(i - 1)).compareTo(Instant.parse(dates.get(i))) > 0, "orden en " + i);
        }
    }
}
