package org.example.api.config;

import org.example.agents.AgentRegistry;
import org.example.client.LlmClient;
import org.example.client.OllamaClient;
import org.example.config.Config;
import org.example.pipeline.AgentPipelineExecutor;
import org.example.pipeline.PipelineRegistry;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Cablea el núcleo puro de dominio (sin dependencias de Spring) como beans de la API.
 */
@Configuration
public class CoreConfig {

    @Bean
    public Config appConfig() {
        return Config.load();
    }

    @Bean(destroyMethod = "close")
    public LlmClient llmClient(Config config) {
        return new OllamaClient(config);
    }

    @Bean
    public AgentRegistry agentRegistry() {
        return AgentRegistry.defaultRegistry();
    }

    @Bean
    public PipelineRegistry pipelineRegistry() {
        return PipelineRegistry.defaultRegistry();
    }

    @Bean
    public AgentPipelineExecutor agentPipelineExecutor(LlmClient llmClient, AgentRegistry agentRegistry) {
        return new AgentPipelineExecutor(llmClient, agentRegistry);
    }

    @Bean(destroyMethod = "shutdownNow")
    public ExecutorService streamingExecutor() {
        return Executors.newVirtualThreadPerTaskExecutor();
    }
}
