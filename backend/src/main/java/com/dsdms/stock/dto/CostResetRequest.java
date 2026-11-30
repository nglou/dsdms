package com.dsdms.stock.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

public record CostResetRequest(
        @NotNull @Positive @Digits(integer = 8, fraction = 4) BigDecimal avgCost,
        @NotBlank @Size(max = 500) String reason) {
}
