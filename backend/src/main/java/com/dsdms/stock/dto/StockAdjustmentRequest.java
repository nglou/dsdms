package com.dsdms.stock.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

public record StockAdjustmentRequest(
        @Min(-10_000_000) @Max(10_000_000) Integer deltaLitres,
        @Max(10_000_000) Integer countedOnHand,
        @NotBlank String reason) {
}
