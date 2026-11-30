package com.dsdms.stock.dto;

import com.dsdms.stock.MovementType;
import com.dsdms.stock.ReceiptMode;

import java.math.BigDecimal;
import java.time.Instant;

public record MovementResponse(long id, Instant createdAt, MovementType type, int onHandDelta, int committedDelta,
        int onHandAfter, int committedAfter, Long orderId, String orderNo, String reference, String reason,
        String notes, ReceiptMode receiptMode, BigDecimal purchasePrice, BigDecimal pickupCost,
        BigDecimal landedCost, BigDecimal avgCostAfter, String createdByName) {
}
