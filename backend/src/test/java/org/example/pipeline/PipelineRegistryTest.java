package org.example.pipeline;

import org.example.agents.AgentRegistry;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PipelineRegistryTest {

    @Test
    void registroPorDefectoIncluyePipelineDeDesarrollo() {
        PipelineRegistry registry = PipelineRegistry.defaultRegistry();

        assertEquals(List.of("code-dev-pipeline", "bugfix-pipeline", "user-stories-pipeline"),
                registry.all().stream().map(PipelineDefinition::id).toList());
        PipelineDefinition devPipeline = registry.findById("code-dev-pipeline").orElseThrow();
        // The select already says "Pipeline": the display name is just the stage sequence.
        assertEquals("Code → Tests → Review", devPipeline.displayName());
        assertEquals(3, devPipeline.steps().size());
        assertEquals("code-generator", devPipeline.steps().get(0).agentId());
        assertEquals("test-generator", devPipeline.steps().get(1).agentId());
        assertEquals("code-reviewer", devPipeline.steps().get(2).agentId());
        assertTrue(registry.findById("nonexistent").isEmpty());
    }

    @Test
    void pipelineBugfixEncadenaDiagnosticoCorreccionYTestDeRegresion() {
        PipelineDefinition bugfix = PipelineRegistry.defaultRegistry().findById("bugfix-pipeline").orElseThrow();

        assertEquals("Diagnose → Fix → Regression test", bugfix.displayName());
        assertFalse(bugfix.description().isBlank());
        assertEquals(List.of("bug-diagnoser", "bug-fixer", "test-generator"),
                bugfix.steps().stream().map(PipelineStep::agentId).toList());
        assertEquals(List.of("Diagnosis", "Fix", "Regression test"),
                bugfix.steps().stream().map(PipelineStep::displayName).toList());

        String original = "int div(int a, int b) { return a / b; }\njava.lang.ArithmeticException: / by zero\n\tat Calc.div(Calc.java:3)";

        String diagnoseInput = bugfix.steps().get(0).inputMapper()
                .apply(new PipelineContext(original, null, List.of()));
        assertEquals(original, diagnoseInput);

        String diagnosis = "Root cause: division by zero without validating b.";
        String fixInput = bugfix.steps().get(1).inputMapper().apply(new PipelineContext(
                original, diagnosis, List.of(completed("diagnose-bug", "bug-diagnoser", diagnosis))));
        assertTrue(fixInput.contains("Original specification"), fixInput);
        assertTrue(fixInput.contains("java.lang.ArithmeticException: / by zero"), fixInput);
        assertTrue(fixInput.contains("int div(int a, int b)"), fixInput);
        assertTrue(fixInput.contains(diagnosis), fixInput);

        String fixedCode = "int div(int a, int b) { if (b == 0) throw new IllegalArgumentException(); return a / b; }";
        String regressionInput = bugfix.steps().get(2).inputMapper().apply(new PipelineContext(
                original, fixedCode, List.of(
                        completed("diagnose-bug", "bug-diagnoser", diagnosis),
                        completed("fix-bug", "bug-fixer", fixedCode))));
        assertTrue(regressionInput.contains("Original specification"), regressionInput);
        assertTrue(regressionInput.contains("java.lang.ArithmeticException: / by zero"), regressionInput);
        assertTrue(regressionInput.contains(fixedCode), regressionInput);
        assertTrue(regressionInput.contains("JUnit 5"), regressionInput);
        assertTrue(regressionInput.contains("reproduces the original bug"), regressionInput);
        assertTrue(regressionInput.contains("passes with the fix"), regressionInput);
    }

    @Test
    void pipelineHistoriasEncadenaHistoriasYGherkin() {
        PipelineDefinition stories = PipelineRegistry.defaultRegistry().findById("user-stories-pipeline").orElseThrow();

        assertEquals("Stories → Criteria → Gherkin", stories.displayName());
        assertFalse(stories.description().isBlank());
        assertEquals(List.of("story-writer", "gherkin-writer"),
                stories.steps().stream().map(PipelineStep::agentId).toList());
        assertEquals(List.of("Stories & criteria", "Gherkin scenarios"),
                stories.steps().stream().map(PipelineStep::displayName).toList());

        String requirement = "Users must be able to reset their password via email.";
        assertEquals(requirement, stories.steps().get(0).inputMapper()
                .apply(new PipelineContext(requirement, null, List.of())));

        String written = "As a user, I want to reset my password, so that I can sign in again.";
        String gherkinInput = stories.steps().get(1).inputMapper().apply(new PipelineContext(
                requirement, written, List.of(completed("write-stories", "story-writer", written))));
        assertTrue(gherkinInput.contains("Original specification"), gherkinInput);
        assertTrue(gherkinInput.contains(requirement), gherkinInput);
        assertTrue(gherkinInput.contains(written), gherkinInput);
    }

    @Test
    void todosLosAgentesDeLosPipelinesPorDefectoEstanRegistrados() {
        AgentRegistry agents = AgentRegistry.defaultRegistry();
        PipelineRegistry.defaultRegistry().all().stream()
                .flatMap(p -> p.steps().stream())
                .forEach(step -> assertTrue(agents.findById(step.agentId()).isPresent(),
                        "Agente no registrado: " + step.agentId()));
    }

    private static StepResult completed(String stepId, String agentId, String output) {
        return new StepResult(stepId, agentId, stepId, "llama3.2:3b", output, 1L, ExecutionStatus.COMPLETED, null);
    }

    @Test
    void rechazaPipelinesVaciosODuplicados() {
        assertThrows(IllegalArgumentException.class, () -> PipelineRegistry.of(List.of()));

        PipelineDefinition p1 = new PipelineDefinition("dup", "Uno", "Desc",
                List.of(PipelineStep.of("s1", "code-generator", "Paso 1")));
        PipelineDefinition p2 = new PipelineDefinition("dup", "Dos", "Desc",
                List.of(PipelineStep.of("s1", "code-generator", "Paso 1")));
        assertThrows(IllegalArgumentException.class, () -> PipelineRegistry.of(List.of(p1, p2)));
    }

    @Test
    void definicionRechazaPasosVaciosOStepIdsDuplicados() {
        assertThrows(IllegalArgumentException.class,
                () -> new PipelineDefinition("p1", "P1", "Desc", List.of()));

        PipelineStep dup1 = PipelineStep.of("step", "code-generator", "Uno");
        PipelineStep dup2 = PipelineStep.of("step", "test-generator", "Dos");
        assertThrows(IllegalArgumentException.class,
                () -> new PipelineDefinition("p1", "P1", "Desc", List.of(dup1, dup2)));
    }
}
