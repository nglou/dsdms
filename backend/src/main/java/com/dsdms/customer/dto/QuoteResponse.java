package com.dsdms.customer.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record QuoteResponse(long basePriceId, Instant priceEffectiveFrom, BigDecimal basePrice,
        BigDecimal priceAdjustment, BigDecimal unitPrice) {
}
