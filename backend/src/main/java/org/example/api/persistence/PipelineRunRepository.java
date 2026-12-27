package org.example.api.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;

public interface PipelineRunRepository extends JpaRepository<PipelineRunEntity, String> {

    List<PipelineRunEntity> findAllByOrderByCreatedAtDesc();

    /**
     * Carga en una sola consulta el desglose por paso de varias corridas, sin columnas LOB.
     */
    @Query("""
            select new org.example.api.persistence.StepSummaryRow(
                s.run.id, s.stepIndex, s.stepId, s.agentId, s.displayName, s.status, s.durationMs)
            from StepRunEntity s
            where s.run.id in :runIds
            order by s.stepIndex asc
            """)
    List<StepSummaryRow> findStepSummariesByRunIds(@Param("runIds") Collection<String> runIds);
}
