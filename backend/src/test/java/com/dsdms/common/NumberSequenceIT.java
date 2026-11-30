package com.dsdms.common;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class NumberSequenceIT extends IntegrationTest {

    @Autowired NumberSequenceService sequences;
    @Autowired TransactionTemplate tx;

    @Test
    void sequencePerDayStartsAtOne() {
        LocalDate day = LocalDate.of(2026, 11, 29);
        assertThat(next("SO", day)).isEqualTo(1);
        assertThat(next("SO", day)).isEqualTo(2);
        assertThat(next("SO", day.plusDays(1))).isEqualTo(1);
        assertThat(next("OTHER", day)).isEqualTo(1);
    }

    private int next(String prefix, LocalDate day) {
        return tx.execute(s -> sequences.next(prefix, day));
    }

    @Test
    void needsATransaction() {
        assertThatThrownBy(() -> sequences.next("SO", LocalDate.of(2026, 11, 29)))
                .isInstanceOf(IllegalTransactionStateException.class);
    }
}
