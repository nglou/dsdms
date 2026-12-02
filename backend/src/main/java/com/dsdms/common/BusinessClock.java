package com.dsdms.common;

import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;

/** The one source of "now" and "today". The business date uses {@code app.timezone}, never the JVM zone. */
@Component
public class BusinessClock {

    private final Clock clock;
    private final ZoneId zone;

    public BusinessClock(Clock clock, AppProperties props) {
        this.clock = clock;
        this.zone = props.timezone();
    }

    public LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), zone);
    }

    public Instant now() {
        return clock.instant();
    }

    /** PostgreSQL keeps microseconds, so "now" is cut to that to make a response match the stored row. */
    public Instant nowMicros() {
        return clock.instant().truncatedTo(ChronoUnit.MICROS);
    }
}
