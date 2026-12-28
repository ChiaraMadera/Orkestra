package org.example.pipeline;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

class PipelineRegistryTest {

    @Test
    void registroPorDefectoIncluyePipelineDeDesarrollo() {
        PipelineRegistry registry = PipelineRegistry.defaultRegistry();

        assertEquals(1, registry.all().size());
        PipelineDefinition devPipeline = registry.findById("code-dev-pipeline").orElseThrow();
        // El select ya dice "Pipeline": el nombre visible es solo la secuencia de etapas.
        assertEquals("Código → Tests → Review", devPipeline.displayName());
        assertEquals(3, devPipeline.steps().size());
        assertEquals("code-generator", devPipeline.steps().get(0).agentId());
        assertEquals("test-generator", devPipeline.steps().get(1).agentId());
        assertEquals("code-reviewer", devPipeline.steps().get(2).agentId());
        assertTrue(registry.findById("inexistente").isEmpty());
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
