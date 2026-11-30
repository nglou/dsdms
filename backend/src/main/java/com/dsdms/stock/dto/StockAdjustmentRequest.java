package com.dsdms.stock.dto;

import jakarta.validation.constraints.NotBlank;

public record StockAdjustmentRequest(Integer deltaLitres, Integer countedOnHand, @NotBlank String reason) {
}
