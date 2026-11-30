package com.dsdms.stock.dto;

import com.dsdms.stock.ReceiptMode;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record ReceiptRequest(
        @NotNull @Positive @Max(10_000_000) Integer litres,
        @NotBlank @Size(max = 100) String reference,
        @Size(max = 500) String notes,
        @NotNull ReceiptMode mode,
        @NotNull @Positive @Digits(integer = 8, fraction = 4) BigDecimal purchasePrice,
        @PositiveOrZero @Digits(integer = 8, fraction = 4) BigDecimal pickupCost) {
}
