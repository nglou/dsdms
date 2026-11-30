package com.dsdms.common;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;

/**
 * Gap-free daily counters (order numbers). The upsert row-locks the (prefix, day) row until the caller's
 * transaction ends, so concurrent callers queue and a rolled-back caller does not burn a number.
 */
@Service
public class NumberSequenceService {

    @PersistenceContext
    private EntityManager em;

    @Transactional(propagation = Propagation.MANDATORY)
    public int next(String prefix, LocalDate day) {
        Number value = (Number) em.createNativeQuery("""
                INSERT INTO number_sequence (prefix, seq_date, last_value) VALUES (:prefix, :day, 1)
                ON CONFLICT (prefix, seq_date) DO UPDATE SET last_value = number_sequence.last_value + 1
                RETURNING last_value
                """)
                .setParameter("prefix", prefix)
                .setParameter("day", day)
                .getSingleResult();
        return value.intValue();
    }
}
