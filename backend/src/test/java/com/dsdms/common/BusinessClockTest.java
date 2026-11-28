package com.dsdms.common;

import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZoneOffset;

import static org.assertj.core.api.Assertions.assertThat;

class BusinessClockTest {

    private static final Clock FIXED = Clock.fixed(Instant.parse("2026-11-26T17:30:00Z"), ZoneOffset.UTC);

    private static BusinessClock clockIn(String zone) {
        return new BusinessClock(FIXED, new AppProperties(ZoneId.of(zone), true, null));
    }

    @Test
    void todayUsesConfiguredZoneNotUtc() {
        assertThat(clockIn("Asia/Manila").today()).isEqualTo(LocalDate.of(2026, 11, 27));
        assertThat(clockIn("UTC").today()).isEqualTo(LocalDate.of(2026, 11, 26));
    }

    @Test
    void nowReturnsClockInstant() {
        assertThat(clockIn("Asia/Manila").now()).isEqualTo(Instant.parse("2026-11-26T17:30:00Z"));
    }
}
