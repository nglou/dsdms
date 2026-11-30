package com.dsdms.customer.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record PriceAdjustmentRequest(
        @NotNull @Digits(integer = 8, fraction = 4) BigDecimal priceAdjustment,
        @NotNull Integer version) {
}
