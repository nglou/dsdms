package com.dsdms.stock.dto;

import java.math.BigDecimal;

public record StockResponse(int onHand, int committed, int available, int oversold, boolean recountNeeded,
        BigDecimal avgCost, BigDecimal stockValue, int confirmableLitres, boolean priceReviewOpen) {

    /** Management-only figures blanked: average cost and stock value. */
    public StockResponse withoutCost() {
        return new StockResponse(onHand, committed, available, oversold, recountNeeded, null, null,
                confirmableLitres, priceReviewOpen);
    }
}
