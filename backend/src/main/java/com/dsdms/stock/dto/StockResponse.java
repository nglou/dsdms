package com.dsdms.stock.dto;

import java.math.BigDecimal;

public record StockResponse(int onHand, int committed, int available, int oversold, boolean recountNeeded,
        BigDecimal avgCost, BigDecimal stockValue, int confirmableLitres, boolean priceReviewOpen) {
}
