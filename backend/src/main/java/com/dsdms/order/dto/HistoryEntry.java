package com.dsdms.order.dto;

import java.time.Instant;
import java.util.Map;

/** One step in an order's history; {@code byName} is null when the change had no signed-in user. */
public record HistoryEntry(Instant at, String action, String byName, Map<String, Object> before,
        Map<String, Object> after) {
}
