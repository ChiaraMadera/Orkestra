package org.example.api.persistence;

import org.example.api.web.ApiDtos.RunDetailDto;
import org.example.api.web.ApiDtos.RunSummaryDto;
import org.example.api.web.ApiDtos.StepRunDto;
import org.example.pipeline.PipelineResult;
import org.example.pipeline.StepResult;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * Persiste y consulta el historial de corridas y sus métricas por paso.
 */
@Service
public class RunHistoryService {

    private final PipelineRunRepository repository;

    public RunHistoryService(PipelineRunRepository repository) {
        this.repository = repository;
    }

    @Transactional
    public String save(PipelineResult result) {
        String runId = UUID.randomUUID().toString();
        PipelineRunEntity entity = new PipelineRunEntity(
                runId,
                result.pipelineId(),
                result.pipelineName(),
                result.originalInput(),
                result.model() != null ? result.model() : "",
                result.status(),
                result.totalDurationMs(),
                truncateError(result.errorMessage()),
                Instant.now()
        );

        List<StepResult> steps = result.steps();
        for (int i = 0; i < steps.size(); i++) {
            StepResult step = steps.get(i);
            entity.addStep(new StepRunEntity(
                    i,
                    step.stepId(),
                    step.agentId(),
                    step.displayName(),
                    step.model() != null ? step.model() : "",
                    step.output(),
                    step.durationMs(),
                    step.status(),
                    truncateError(step.errorMessage())
            ));
        }

        repository.save(entity);
        return runId;
    }

    @Transactional(readOnly = true)
    public List<RunSummaryDto> listRecent() {
        return repository.findAllByOrderByCreatedAtDesc().stream()
                .map(run -> new RunSummaryDto(
                        run.getId(),
                        run.getPipelineId(),
                        run.getPipelineName(),
                        run.getModel(),
                        run.getStatus(),
                        run.getTotalDurationMs(),
                        run.getSteps().size(),
                        run.getCreatedAt()
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public Optional<RunDetailDto> findById(String id) {
        return repository.findById(id).map(run -> new RunDetailDto(
                run.getId(),
                run.getPipelineId(),
                run.getPipelineName(),
                run.getOriginalInput(),
                run.getModel(),
                run.getStatus(),
                run.getTotalDurationMs(),
                run.getErrorMessage(),
                run.getCreatedAt(),
                run.getSteps().stream()
                        .map(step -> new StepRunDto(
                                step.getStepIndex(),
                                step.getStepId(),
                                step.getAgentId(),
                                step.getDisplayName(),
                                step.getModel(),
                                step.getOutput(),
                                step.getDurationMs(),
                                step.getStatus(),
                                step.getErrorMessage()
                        ))
                        .toList()
        ));
    }

    private static String truncateError(String message) {
        if (message == null || message.length() <= 1000) {
            return message;
        }
        return message.substring(0, 997) + "...";
    }
}
