package org.example.pipeline;

import org.example.agents.AgentDefinition;
import org.example.agents.AgentRegistry;
import org.example.agents.IAgent;
import org.example.client.LlmClient;

import java.util.ArrayList;
import java.util.List;
import java.util.Objects;
import java.util.function.BooleanSupplier;
import java.util.function.Consumer;
import java.util.function.LongSupplier;

/**
 * Orquestador puro de pipelines multi-agente.
 *
 * <p>Ejecuta los pasos en orden encadenando salidas a través de {@link PipelineContext},
 * emite eventos de progreso en tiempo real vía {@link PipelineEvent}, mide la latencia
 * por paso y soporta cancelación cooperativa.
 */
public class AgentPipelineExecutor {

    private final LlmClient llmClient;
    private final AgentRegistry agentRegistry;
    private final LongSupplier nanoTimeSupplier;

    public AgentPipelineExecutor(LlmClient llmClient, AgentRegistry agentRegistry) {
        this(llmClient, agentRegistry, System::nanoTime);
    }

    AgentPipelineExecutor(LlmClient llmClient, AgentRegistry agentRegistry, LongSupplier nanoTimeSupplier) {
        this.llmClient = Objects.requireNonNull(llmClient, "llmClient");
        this.agentRegistry = Objects.requireNonNull(agentRegistry, "agentRegistry");
        this.nanoTimeSupplier = Objects.requireNonNull(nanoTimeSupplier, "nanoTimeSupplier");
    }

    public PipelineResult execute(
            PipelineDefinition pipeline,
            String input,
            String model,
            Consumer<PipelineEvent> onEvent,
            BooleanSupplier cancelled) {
        Objects.requireNonNull(pipeline, "pipeline");
        if (input == null || input.isBlank()) {
            throw new IllegalArgumentException("La entrada del pipeline no puede estar vacía");
        }

        String effectiveModel = (model != null && !model.isBlank()) ? model.trim() : llmClient.defaultModel();
        String modelOverride = (model != null && !model.isBlank()) ? model.trim() : null;
        Consumer<PipelineEvent> listener = onEvent != null ? onEvent : event -> {};
        BooleanSupplier cancelCheck = cancelled != null ? cancelled : () -> false;

        long pipelineStartNs = nanoTimeSupplier.getAsLong();
        List<StepResult> stepResults = new ArrayList<>();
        String previousOutput = null;
        int totalSteps = pipeline.steps().size();

        for (int i = 0; i < totalSteps; i++) {
            if (isCancelled(cancelCheck)) {
                PipelineResult result = buildResult(
                        pipeline, input, effectiveModel, stepResults,
                        elapsedMs(pipelineStartNs), ExecutionStatus.CANCELLED, "Ejecución cancelada");
                listener.accept(new PipelineEvent.PipelineCancelled(result));
                return result;
            }

            PipelineStep step = pipeline.steps().get(i);
            final int stepIndex = i;
            long stepStartNs = nanoTimeSupplier.getAsLong();

            AgentDefinition agentDef = agentRegistry.findById(step.agentId()).orElse(null);
            if (agentDef == null) {
                String error = "Agente no registrado en el pipeline: " + step.agentId();
                StepResult failedStep = new StepResult(
                        step.stepId(), step.agentId(), step.displayName(),
                        effectiveModel, "", elapsedMs(stepStartNs), ExecutionStatus.FAILED, error);
                stepResults.add(failedStep);
                listener.accept(new PipelineEvent.StepFailed(stepIndex, failedStep));

                PipelineResult failedResult = buildResult(
                        pipeline, input, effectiveModel, stepResults,
                        elapsedMs(pipelineStartNs), ExecutionStatus.FAILED, error);
                listener.accept(new PipelineEvent.PipelineFailed(failedResult));
                return failedResult;
            }

            PipelineContext context = new PipelineContext(input, previousOutput, stepResults);
            String stepInput = step.inputMapper().apply(context);

            listener.accept(new PipelineEvent.StepStarted(
                    stepIndex, totalSteps, step.stepId(), step.agentId(), step.displayName(), effectiveModel));

            try {
                IAgent agent = agentDef.create(llmClient);
                String output = agent.executeStreaming(stepInput, modelOverride, chunk -> {
                    if (!isCancelled(cancelCheck)) {
                        listener.accept(new PipelineEvent.StepChunk(stepIndex, step.stepId(), chunk));
                    }
                });

                long stepDurationMs = elapsedMs(stepStartNs);
                if (isCancelled(cancelCheck)) {
                    StepResult cancelledStep = new StepResult(
                            step.stepId(), step.agentId(), step.displayName(),
                            effectiveModel, output, stepDurationMs, ExecutionStatus.CANCELLED, "Ejecución cancelada");
                    stepResults.add(cancelledStep);
                    PipelineResult cancelledResult = buildResult(
                            pipeline, input, effectiveModel, stepResults,
                            elapsedMs(pipelineStartNs), ExecutionStatus.CANCELLED, "Ejecución cancelada");
                    listener.accept(new PipelineEvent.PipelineCancelled(cancelledResult));
                    return cancelledResult;
                }

                StepResult completedStep = new StepResult(
                        step.stepId(), step.agentId(), step.displayName(),
                        effectiveModel, output, stepDurationMs, ExecutionStatus.COMPLETED, null);
                stepResults.add(completedStep);
                previousOutput = output;
                listener.accept(new PipelineEvent.StepCompleted(stepIndex, completedStep));
            } catch (RuntimeException ex) {
                long stepDurationMs = elapsedMs(stepStartNs);
                if (isCancelled(cancelCheck)) {
                    StepResult cancelledStep = new StepResult(
                            step.stepId(), step.agentId(), step.displayName(),
                            effectiveModel, "", stepDurationMs, ExecutionStatus.CANCELLED, "Ejecución cancelada");
                    stepResults.add(cancelledStep);
                    PipelineResult cancelledResult = buildResult(
                            pipeline, input, effectiveModel, stepResults,
                            elapsedMs(pipelineStartNs), ExecutionStatus.CANCELLED, "Ejecución cancelada");
                    listener.accept(new PipelineEvent.PipelineCancelled(cancelledResult));
                    return cancelledResult;
                }

                String error = ex.getMessage() != null ? ex.getMessage() : ex.getClass().getSimpleName();
                StepResult failedStep = new StepResult(
                        step.stepId(), step.agentId(), step.displayName(),
                        effectiveModel, "", stepDurationMs, ExecutionStatus.FAILED, error);
                stepResults.add(failedStep);
                listener.accept(new PipelineEvent.StepFailed(stepIndex, failedStep));

                PipelineResult failedResult = buildResult(
                        pipeline, input, effectiveModel, stepResults,
                        elapsedMs(pipelineStartNs), ExecutionStatus.FAILED, error);
                listener.accept(new PipelineEvent.PipelineFailed(failedResult));
                return failedResult;
            }
        }

        PipelineResult completed = buildResult(
                pipeline, input, effectiveModel, stepResults,
                elapsedMs(pipelineStartNs), ExecutionStatus.COMPLETED, null);
        listener.accept(new PipelineEvent.PipelineCompleted(completed));
        return completed;
    }

    private boolean isCancelled(BooleanSupplier cancelCheck) {
        return cancelCheck.getAsBoolean() || Thread.currentThread().isInterrupted();
    }

    private long elapsedMs(long startNs) {
        long delta = nanoTimeSupplier.getAsLong() - startNs;
        return Math.max(0L, delta / 1_000_000L);
    }

    private PipelineResult buildResult(
            PipelineDefinition pipeline,
            String input,
            String model,
            List<StepResult> steps,
            long totalDurationMs,
            ExecutionStatus status,
            String errorMessage) {
        return new PipelineResult(
                pipeline.id(),
                pipeline.displayName(),
                input,
                model,
                steps,
                totalDurationMs,
                status,
                errorMessage
        );
    }
}
