package com.dsdms.stock;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.Instant;
import java.util.Collection;
import java.util.Optional;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

    long countByTypeAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(MovementType type, Instant from, Instant to);

    long countByTypeAndIdGreaterThanEqual(MovementType type, long id);

    Optional<StockMovement> findFirstByTypeAndIdGreaterThanEqualOrderByIdDesc(MovementType type, long id);

    @Query("""
            select m from StockMovement m
            where m.type in :types and m.createdAt >= :from and m.createdAt < :to
            """)
    Page<StockMovement> search(@Param("types") Collection<MovementType> types, @Param("from") Instant from,
            @Param("to") Instant to, Pageable pageable);

    @Query("select coalesce(sum(m.onHandDelta), 0) from StockMovement m")
    long sumOnHandDelta();

    @Query("select coalesce(sum(m.committedDelta), 0) from StockMovement m")
    long sumCommittedDelta();
}
