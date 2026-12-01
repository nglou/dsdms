package com.dsdms.dashboard.dto;

import com.dsdms.price.dto.PriceReviewResponse;
import com.dsdms.stock.dto.StockResponse;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** Tiles a caller may not see are null (spec S3, 02-roles). */
public record DashboardResponse(LocalDate today, PriceTile price, StockResponse stock, PriceReviewResponse priceReview,
        Long awaitingApproval, OrdersToday ordersToday, Integer myOpenNewOrders, Alerts alerts) {

    public record PriceTile(BigDecimal current, Instant since, BigDecimal nextPrice, Instant nextFrom,
            BigDecimal avgCost, BigDecimal margin) {
    }

    /** Orders created today (Manila), by their current state. */
    public record OrdersToday(long newCount, long awaitingApproval, long confirmed, long delivered, long cancelled) {
    }

    public record Alerts(long stockAdjustmentsToday, boolean recountNeeded, int oversold) {
    }
}
