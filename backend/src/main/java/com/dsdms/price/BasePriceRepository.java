package com.dsdms.price;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

public interface BasePriceRepository extends JpaRepository<BasePrice, Long> {

    /** The change in force at {@code at}: the latest one with effective_from at or before it. */
    Optional<BasePrice> findFirstByEffectiveFromLessThanEqualOrderByEffectiveFromDesc(Instant at);

    List<BasePrice> findByEffectiveFromGreaterThanOrderByEffectiveFromAsc(Instant after);

    /** Changes with {@code from <= effective_from < to}, oldest first. */
    List<BasePrice> findByEffectiveFromGreaterThanEqualAndEffectiveFromLessThanOrderByEffectiveFromAsc(
            Instant from, Instant to);

    boolean existsByEffectiveFrom(Instant effectiveFrom);

    boolean existsByEffectiveFromAndIdNot(Instant effectiveFrom, Long id);

}
