package com.dsdms.audit.dto;

import tools.jackson.databind.JsonNode;

import java.time.Instant;

/** One audited change; {@code before}/{@code after} are the stored JSON snapshots (null when there was none). */
public record AuditEntry(long id, String entityType, long entityId, String action, Long changedBy,
        String changedByName, Instant changedAt, JsonNode before, JsonNode after) {
}
