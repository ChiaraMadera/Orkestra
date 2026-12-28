package org.example.api.persistence;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.util.List;

public interface PipelineRunRepository extends JpaRepository<PipelineRunEntity, String> {

    List<PipelineRunEntity> findAllByOrderByCreatedAtDesc();

    /**
     * Carga en una sola consulta, de tamaño constante (sin lista de parámetros), el desglose por paso
     * de todas las corridas, sin columnas LOB. Usa el mismo criterio que {@link #findAllByOrderByCreatedAtDesc()}
     * (todas las corridas), ordenado por corrida y luego por índice de paso.
     */
    @Query("""
            select new org.example.api.persistence.StepSummaryRow(
                r.id, s.stepIndex, s.stepId, s.agentId, s.displayName, s.status, s.durationMs)
            from StepRunEntity s
            join s.run r
            order by r.createdAt desc, r.id asc, s.stepIndex asc
            """)
    List<StepSummaryRow> findAllStepSummaries();
}
