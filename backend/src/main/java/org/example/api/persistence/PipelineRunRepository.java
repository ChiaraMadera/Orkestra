package org.example.api.persistence;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface PipelineRunRepository extends JpaRepository<PipelineRunEntity, String> {

    /** Loads one page of runs; callers pass the sort (createdAt desc) and the limit through the {@link Pageable}. */
    List<PipelineRunEntity> findBy(Pageable pageable);

    /**
     * Loads in one constant-size query (a single bind, no IN list) the per-step breakdown of the runs created
     * at or after {@code since}, without LOB columns. Ordered by run and then by step index.
     */
    @Query("""
            select new org.example.api.persistence.StepSummaryRow(
                r.id, s.stepIndex, s.stepId, s.agentId, s.displayName, s.status, s.durationMs)
            from StepRunEntity s
            join s.run r
            where r.createdAt >= :since
            order by r.createdAt desc, r.id asc, s.stepIndex asc
            """)
    List<StepSummaryRow> findAllStepSummaries(@Param("since") Instant since);
}
