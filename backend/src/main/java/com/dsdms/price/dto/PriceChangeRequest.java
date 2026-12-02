package com.dsdms.price.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.Instant;

/** {@code effectiveFrom} null on create means "effective now"; {@code version} is required on update. */
public record PriceChangeRequest(
        @NotNull @Positive @Digits(integer = 4, fraction = 4) BigDecimal basePrice,
        Instant effectiveFrom,
        @Size(max = 500) String notes,
        Integer version) {
}
