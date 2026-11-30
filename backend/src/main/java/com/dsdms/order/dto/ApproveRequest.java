package com.dsdms.order.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/**
 * Management approval. With {@code unitPrice} (Management's own price) a {@code reason} is required and the quote
 * check is skipped; without it {@code expectedUnitPrice} is required and checked against the price in force.
 */
public record ApproveRequest(
        BigDecimal expectedUnitPrice,
        @Positive @Digits(integer = 8, fraction = 4) BigDecimal unitPrice,
        @Size(max = 500) String reason,
        @NotNull Integer version) {
}
