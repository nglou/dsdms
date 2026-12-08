package com.dsdms.price.dto;

import java.math.BigDecimal;
import java.time.Instant;

public record PriceReviewResponse(long id, Instant openedAt, String receiptReference, BigDecimal avgCostBefore,
        BigDecimal avgCostNow, BigDecimal basePriceAtOpen, BigDecimal basePriceNow, BigDecimal marginNow,
        int oldPriceLitresStart, int oldPriceLitresRemaining, int uncostedLitres, int receiptCount,
        Instant latestReceiptAt, String latestReceiptReference) {
}
