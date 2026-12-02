package com.dsdms.stock.dto;

import com.dsdms.stock.MovementType;
import com.dsdms.stock.ReceiptMode;

import java.math.BigDecimal;
import java.time.Instant;

public record MovementResponse(long id, Instant createdAt, MovementType type, int onHandDelta, int committedDelta,
        int onHandAfter, int committedAfter, Long orderId, String orderNo, String reference, String reason,
        String notes, ReceiptMode receiptMode, BigDecimal purchasePrice, BigDecimal pickupCost,
        BigDecimal landedCost, BigDecimal avgCostAfter, String createdByName) {

    /**
     * Management-only figures blanked: the average cost, and the reason of a cost reset (free text can carry cost).
     */
    public MovementResponse withoutAverageCost() {
        return copy(type == MovementType.COST_RESET ? null : reason, notes, purchasePrice, pickupCost, landedCost,
                null);
    }

    /** Receipt prices blanked (Management and Inventory keep them), and the notes of a receipt with them. */
    public MovementResponse withoutReceiptPrices() {
        return copy(reason, type == MovementType.RECEIPT ? null : notes, null, null, null, avgCostAfter);
    }

    private MovementResponse copy(String reason, String notes, BigDecimal purchasePrice, BigDecimal pickupCost,
            BigDecimal landedCost, BigDecimal avgCostAfter) {
        return new MovementResponse(id, createdAt, type, onHandDelta, committedDelta, onHandAfter, committedAfter,
                orderId, orderNo, reference, reason, notes, receiptMode, purchasePrice, pickupCost, landedCost,
                avgCostAfter, createdByName);
    }
}
