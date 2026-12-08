package com.dsdms.price.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record PriceResponse(long id, Instant effectiveFrom, BigDecimal basePrice, String notes, boolean inForce,
        boolean scheduled, Instant createdAt, String createdByName, int version) {
}
