package com.dsdms.audit;

import com.dsdms.audit.dto.AuditEntry;
import com.dsdms.common.ApiException;
import com.dsdms.common.AppProperties;
import com.dsdms.common.PageResponse;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/** Reads the audit log back, with the names of the people who made each change. */
@Service
public class AuditQueryService {

    private final AuditLogRepository repository;
    private final AppUserRepository users;
    private final JsonMapper jsonMapper;
    private final ZoneId zone;

    public AuditQueryService(AuditLogRepository repository, AppUserRepository users, JsonMapper jsonMapper,
            AppProperties props) {
        this.zone = props.timezone();
        this.repository = repository;
        this.users = users;
        this.jsonMapper = jsonMapper;
    }

    static final Set<String> ENTITY_TYPES = Set.of("USER", "BASE_PRICE", "PRICE_REVIEW", "APP_SETTING", "CUSTOMER",
            "CUSTOMER_ADDRESS", "SALES_ORDER");
    private static final int MAX_PAGE_SIZE = 200;
    private static final Instant FAR_PAST = Instant.parse("1970-01-01T00:00:00Z");
    private static final Instant FAR_FUTURE = Instant.parse("3000-01-01T00:00:00Z");

    /** Every change to one record, oldest first. */
    @Transactional(readOnly = true)
    public List<AuditEntry> forEntity(String entityType, long entityId) {
        return toEntries(repository.findByEntityTypeAndEntityIdOrderByChangedAtAscIdAsc(entityType, entityId));
    }

    /**
     * Newest first. Null filters match anything; {@code from}/{@code to} are Manila dates, both inclusive.
     */
    @Transactional(readOnly = true)
    public PageResponse<AuditEntry> search(String entityType, Long entityId, LocalDate from, LocalDate to, int page,
            int size) {
        if (entityType != null && !ENTITY_TYPES.contains(entityType)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "Unknown entity type: " + entityType);
        }
        Instant start = from == null ? FAR_PAST : from.atStartOfDay(zone).toInstant();
        Instant end = to == null ? FAR_FUTURE : to.plusDays(1).atStartOfDay(zone).toInstant();
        int safeSize = size < 1 ? 50 : Math.min(size, MAX_PAGE_SIZE);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), safeSize,
                Sort.by(Sort.Order.desc("changedAt"), Sort.Order.desc("id")));
        Page<AuditLog> result = repository.search(entityType, entityId, start, end, pageable);
        List<AuditEntry> entries = toEntries(result.getContent());
        return new PageResponse<>(entries, result.getTotalElements(), result.getNumber(), result.getSize());
    }

    private List<AuditEntry> toEntries(List<AuditLog> rows) {
        Set<Long> ids = rows.stream().map(AuditLog::getChangedBy).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> names = new HashMap<>();
        for (AppUser u : users.findAllById(ids)) {
            names.put(u.getId(), u.getFullName());
        }
        return rows.stream().map(r -> new AuditEntry(r.getId(), r.getEntityType(), r.getEntityId(), r.getAction(),
                r.getChangedBy(), r.getChangedBy() == null ? null : names.get(r.getChangedBy()), r.getChangedAt(),
                parse(r.getBefore()), parse(r.getAfter()))).toList();
    }

    private JsonNode parse(String json) {
        return json == null ? null : jsonMapper.readTree(json);
    }
}
