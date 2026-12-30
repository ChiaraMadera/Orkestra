package org.example.api.web;

import org.example.agents.AgentDefinition;
import org.example.agents.AgentRegistry;
import org.example.api.persistence.RunHistoryService;
import org.example.api.web.ApiDtos.ExecuteRequest;
import org.example.api.web.ApiDtos.RunSavedEvent;
import org.example.pipeline.AgentPipelineExecutor;
import org.example.pipeline.PipelineDefinition;
import org.example.pipeline.PipelineEvent;
import org.example.pipeline.PipelineRegistry;
import org.example.pipeline.PipelineResult;
import org.example.pipeline.PipelineStep;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Future;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Ejecuta pipelines multi-agente y agentes individuales transmitiendo eventos en vivo vía SSE.
 */
@RestController
@RequestMapping("/api")
public class PipelineExecutionController {

    private static final Logger log = LoggerFactory.getLogger(PipelineExecutionController.class);
    private static final long SSE_TIMEOUT_MS = 15L * 60L * 1000L;
    private static final String TEXT_EVENT_STREAM_UTF8 = MediaType.TEXT_EVENT_STREAM_VALUE + ";charset=UTF-8";

    private final PipelineRegistry pipelineRegistry;
    private final AgentRegistry agentRegistry;
    private final AgentPipelineExecutor pipelineExecutor;
    private final RunHistoryService runHistoryService;
    private final ExecutorService streamingExecutor;
    private final ScheduledExecutorService sseHeartbeatScheduler;
    private final long heartbeatSeconds;

    public PipelineExecutionController(
            PipelineRegistry pipelineRegistry,
            AgentRegistry agentRegistry,
            AgentPipelineExecutor pipelineExecutor,
            RunHistoryService runHistoryService,
            ExecutorService streamingExecutor,
            ScheduledExecutorService sseHeartbeatScheduler,
            @Value("${app.sse.heartbeat-seconds:15}") long heartbeatSeconds) {
        if (heartbeatSeconds < 1) {
            throw new IllegalArgumentException("app.sse.heartbeat-seconds must be at least 1, was " + heartbeatSeconds);
        }
        this.pipelineRegistry = pipelineRegistry;
        this.agentRegistry = agentRegistry;
        this.pipelineExecutor = pipelineExecutor;
        this.runHistoryService = runHistoryService;
        this.streamingExecutor = streamingExecutor;
        this.sseHeartbeatScheduler = sseHeartbeatScheduler;
        this.heartbeatSeconds = heartbeatSeconds;
    }

    /** Upper bound for the prompt, so a single request cannot send an unbounded body to the model. */
    static final int MAX_INPUT_CHARS = 20_000;
    static final int MAX_MODEL_CHARS = 200;

    @PostMapping(value = "/pipelines/{id}/stream", produces = TEXT_EVENT_STREAM_UTF8)
    public SseEmitter streamPipeline(@PathVariable String id, @RequestBody(required = false) ExecuteRequest request) {
        PipelineDefinition pipeline = pipelineRegistry.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Pipeline not found: " + id));
        validateRequest(request);
        return startStream(pipeline, request.input(), request.model());
    }

    @PostMapping(value = "/agents/{id}/stream", produces = TEXT_EVENT_STREAM_UTF8)
    public SseEmitter streamAgent(@PathVariable String id, @RequestBody(required = false) ExecuteRequest request) {
        AgentDefinition agent = agentRegistry.findById(id)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Agent not found: " + id));
        validateRequest(request);

        PipelineDefinition singleStep = new PipelineDefinition(
                "agent:" + agent.id(),
                agent.displayName(),
                agent.inputLabel(),
                List.of(PipelineStep.of(agent.id(), agent.id(), agent.displayName()))
        );
        return startStream(singleStep, request.input(), request.model());
    }

    private SseEmitter startStream(PipelineDefinition pipeline, String input, String model) {
        SseEmitter emitter = new SseEmitter(SSE_TIMEOUT_MS);
        AtomicBoolean cancelled = new AtomicBoolean(false);
        AtomicBoolean finished = new AtomicBoolean(false);
        AtomicReference<Future<?>> taskRef = new AtomicReference<>();

        Runnable cancelTask = () -> {
            if (!finished.get()) {
                cancelled.set(true);
                Future<?> task = taskRef.get();
                if (task != null) {
                    task.cancel(true);
                }
            }
        };

        // While a step is blocked in an LLM call nothing is written, so a dead client would go unnoticed.
        // The heartbeat writes an SSE comment; a failed write means the client is gone, so cancel the run.
        // SseEmitter serializes writes with its own write lock, so heartbeat and event writes never interleave.
        ScheduledFuture<?> heartbeat = sseHeartbeatScheduler.scheduleWithFixedDelay(() -> {
            try {
                emitter.send(SseEmitter.event().comment("keep-alive"));
            } catch (IOException | IllegalStateException ex) {
                cancelTask.run();
                throw new IllegalStateException("Client disconnected; stopping heartbeat", ex);
            }
        }, heartbeatSeconds, heartbeatSeconds, TimeUnit.SECONDS);

        emitter.onCompletion(() -> {
            heartbeat.cancel(false);
            cancelTask.run();
        });
        emitter.onTimeout(() -> {
            heartbeat.cancel(false);
            cancelTask.run();
            emitter.complete();
        });
        emitter.onError(ex -> {
            heartbeat.cancel(false);
            cancelTask.run();
        });

        Future<?> future = streamingExecutor.submit(() -> {
            try {
                PipelineResult result = pipelineExecutor.execute(
                        pipeline,
                        input,
                        model,
                        event -> sendEvent(emitter, event, cancelled),
                        cancelled::get
                );

                // Limpia la bandera de interrupción antes de persistir el resultado final en JPA/H2.
                Thread.interrupted();
                String runId = runHistoryService.save(result);
                finished.set(true);
                heartbeat.cancel(false);
                if (!cancelled.get()) {
                    sendRaw(emitter, "run_saved", new RunSavedEvent(runId), cancelled);
                    emitter.complete();
                }
            } catch (Exception ex) {
                finished.set(true);
                heartbeat.cancel(false);
                log.error("Unexpected error executing pipeline {}", pipeline.id(), ex);
                if (!cancelled.get()) {
                    emitter.completeWithError(ex);
                }
            }
        });
        taskRef.set(future);
        if (cancelled.get()) {
            future.cancel(true);
        }

        return emitter;
    }

    private void sendEvent(SseEmitter emitter, PipelineEvent event, AtomicBoolean cancelled) {
        sendRaw(emitter, event.type(), event, cancelled);
    }

    private void sendRaw(SseEmitter emitter, String eventName, Object payload, AtomicBoolean cancelled) {
        if (cancelled.get()) {
            return;
        }
        try {
            emitter.send(SseEmitter.event().name(eventName).data(payload, MediaType.APPLICATION_JSON));
        } catch (IOException | IllegalStateException ex) {
            cancelled.set(true);
            Thread.currentThread().interrupt();
        }
    }

    private static void validateRequest(ExecuteRequest request) {
        if (request == null || request.input() == null || request.input().isBlank()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "The 'input' field is required");
        }
        if (request.input().length() > MAX_INPUT_CHARS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The 'input' field must not exceed " + MAX_INPUT_CHARS + " characters");
        }
        if (request.model() != null && request.model().length() > MAX_MODEL_CHARS) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "The 'model' field must not exceed " + MAX_MODEL_CHARS + " characters");
        }
    }
}
