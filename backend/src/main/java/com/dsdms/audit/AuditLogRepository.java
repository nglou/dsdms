package com.dsdms.audit;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.List;

public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {

    List<AuditLog> findByEntityTypeAndEntityIdOrderByChangedAtAscIdAsc(String entityType, Long entityId);

    /** {@code entityType}/{@code entityId} null means any; the time window is {@code [from, to)}. */
    @Query("""
            select a from AuditLog a
            where (:entityType is null or a.entityType = :entityType)
              and (:entityId is null or a.entityId = :entityId)
              and a.changedAt >= :from and a.changedAt < :to
            """)
    Page<AuditLog> search(@Param("entityType") String entityType, @Param("entityId") Long entityId,
            @Param("from") Instant from, @Param("to") Instant to, Pageable pageable);
}
