package com.dsdms.order.dto;

import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;

public record ConfirmRequest(@NotNull BigDecimal expectedUnitPrice, @NotNull Integer version) {
}
