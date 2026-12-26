package org.example.api.web;

import org.example.agents.AgentRegistry;
import org.example.api.web.ApiDtos.AgentDto;
import org.example.api.web.ApiDtos.ModelsResponse;
import org.example.api.web.ApiDtos.PipelineDto;
import org.example.api.web.ApiDtos.PipelineStepDto;
import org.example.client.LlmClient;
import org.example.pipeline.PipelineRegistry;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Expone el catálogo de agentes, pipelines y modelos locales disponibles en Ollama.
 */
@RestController
@RequestMapping("/api")
public class CatalogController {

    private final AgentRegistry agentRegistry;
    private final PipelineRegistry pipelineRegistry;
    private final LlmClient llmClient;

    public CatalogController(AgentRegistry agentRegistry, PipelineRegistry pipelineRegistry, LlmClient llmClient) {
        this.agentRegistry = agentRegistry;
        this.pipelineRegistry = pipelineRegistry;
        this.llmClient = llmClient;
    }

    @GetMapping("/agents")
    public List<AgentDto> listAgents() {
        return agentRegistry.all().stream()
                .map(a -> new AgentDto(a.id(), a.displayName(), a.inputLabel()))
                .toList();
    }

    @GetMapping("/pipelines")
    public List<PipelineDto> listPipelines() {
        return pipelineRegistry.all().stream()
                .map(p -> new PipelineDto(
                        p.id(),
                        p.displayName(),
                        p.description(),
                        p.steps().stream()
                                .map(s -> new PipelineStepDto(s.stepId(), s.agentId(), s.displayName()))
                                .toList()
                ))
                .toList();
    }

    @GetMapping("/models")
    public ModelsResponse listModels() {
        return new ModelsResponse(llmClient.defaultModel(), llmClient.listModels());
    }
}
