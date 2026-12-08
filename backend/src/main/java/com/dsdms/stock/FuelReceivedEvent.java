package com.dsdms.stock;

import java.math.BigDecimal;

/** Published inside the receipt transaction, after the movement is written (price review listens, Task 8). */
public record FuelReceivedEvent(long movementId, String reference, int onHandBefore, int committedBefore,
        BigDecimal avgCostBefore, BigDecimal avgCostAfter) {
}
