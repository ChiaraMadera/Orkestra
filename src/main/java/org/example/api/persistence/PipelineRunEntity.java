package org.example.api.persistence;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.Id;
import jakarta.persistence.Lob;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;
import jakarta.persistence.Table;
import org.example.pipeline.ExecutionStatus;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

/**
 * Registro persistido de una ejecución de pipeline (o agente) con sus pasos y métricas.
 */
@Entity
@Table(name = "pipeline_runs")
public class PipelineRunEntity {

    @Id
    @Column(length = 36)
    private String id;

    @Column(nullable = false)
    private String pipelineId;

    @Column(nullable = false)
    private String pipelineName;

    @Lob
    @Column(nullable = false)
    private String originalInput;

    @Column(nullable = false)
    private String model;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ExecutionStatus status;

    @Column(nullable = false)
    private long totalDurationMs;

    @Column(length = 1000)
    private String errorMessage;

    @Column(nullable = false)
    private Instant createdAt;

    @OneToMany(mappedBy = "run", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.EAGER)
    @OrderBy("stepIndex ASC")
    private List<StepRunEntity> steps = new ArrayList<>();

    protected PipelineRunEntity() {
    }

    public PipelineRunEntity(
            String id,
            String pipelineId,
            String pipelineName,
            String originalInput,
            String model,
            ExecutionStatus status,
            long totalDurationMs,
            String errorMessage,
            Instant createdAt) {
        this.id = id;
        this.pipelineId = pipelineId;
        this.pipelineName = pipelineName;
        this.originalInput = originalInput;
        this.model = model;
        this.status = status;
        this.totalDurationMs = totalDurationMs;
        this.errorMessage = errorMessage;
        this.createdAt = createdAt;
    }

    public void addStep(StepRunEntity step) {
        step.setRun(this);
        this.steps.add(step);
    }

    public String getId() {
        return id;
    }

    public String getPipelineId() {
        return pipelineId;
    }

    public String getPipelineName() {
        return pipelineName;
    }

    public String getOriginalInput() {
        return originalInput;
    }

    public String getModel() {
        return model;
    }

    public ExecutionStatus getStatus() {
        return status;
    }

    public long getTotalDurationMs() {
        return totalDurationMs;
    }

    public String getErrorMessage() {
        return errorMessage;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public List<StepRunEntity> getSteps() {
        return steps;
    }
}
