package com.dsdms.audit;

import com.dsdms.audit.dto.AuditEntry;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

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

    public AuditQueryService(AuditLogRepository repository, AppUserRepository users, JsonMapper jsonMapper) {
        this.repository = repository;
        this.users = users;
        this.jsonMapper = jsonMapper;
    }

    /** Every change to one record, oldest first. */
    @Transactional(readOnly = true)
    public List<AuditEntry> forEntity(String entityType, long entityId) {
        List<AuditLog> rows = repository.findByEntityTypeAndEntityIdOrderByChangedAtAscIdAsc(entityType, entityId);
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
