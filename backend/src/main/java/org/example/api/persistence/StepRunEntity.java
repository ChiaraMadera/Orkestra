package org.example.api.persistence;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.Lob;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import org.example.pipeline.ExecutionStatus;

/**
 * Paso individual persistido perteneciente a una ejecución {@link PipelineRunEntity}.
 */
@Entity
@Table(name = "step_runs")
public class StepRunEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "run_id", nullable = false)
    private PipelineRunEntity run;

    @Column(nullable = false)
    private int stepIndex;

    @Column(nullable = false)
    private String stepId;

    @Column(nullable = false)
    private String agentId;

    @Column(nullable = false)
    private String displayName;

    @Column(nullable = false)
    private String model;

    @Lob
    @Column(nullable = false)
    private String output;

    @Column(nullable = false)
    private long durationMs;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private ExecutionStatus status;

    @Column(length = 1000)
    private String errorMessage;

    protected StepRunEntity() {
    }

    public StepRunEntity(
            int stepIndex,
            String stepId,
            String agentId,
            String displayName,
            String model,
            String output,
            long durationMs,
            ExecutionStatus status,
            String errorMessage) {
        this.stepIndex = stepIndex;
        this.stepId = stepId;
        this.agentId = agentId;
        this.displayName = displayName;
        this.model = model;
        this.output = output != null ? output : "";
        this.durationMs = durationMs;
        this.status = status;
        this.errorMessage = errorMessage;
    }

    void setRun(PipelineRunEntity run) {
        this.run = run;
    }

    public Long getId() {
        return id;
    }

    public int getStepIndex() {
        return stepIndex;
    }

    public String getStepId() {
        return stepId;
    }

    public String getAgentId() {
        return agentId;
    }

    public String getDisplayName() {
        return displayName;
    }

    public String getModel() {
        return model;
    }

    public String getOutput() {
        return output;
    }

    public long getDurationMs() {
        return durationMs;
    }

    public ExecutionStatus getStatus() {
        return status;
    }

    public String getErrorMessage() {
        return errorMessage;
    }
}
