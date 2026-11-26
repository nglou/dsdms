package com.dsdms.audit;

import com.dsdms.common.BusinessClock;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Writes audit rows inside the caller's transaction, so a change and its audit record commit together. */
@Service
public class AuditService {

    private final AuditLogRepository repository;
    private final CurrentUserProvider currentUser;
    private final BusinessClock clock;
    private final JsonMapper jsonMapper;

    public AuditService(AuditLogRepository repository, CurrentUserProvider currentUser, BusinessClock clock,
            JsonMapper jsonMapper) {
        this.repository = repository;
        this.currentUser = currentUser;
        this.clock = clock;
        this.jsonMapper = jsonMapper;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void record(String entityType, Long entityId, String action, Object before, Object after) {
        repository.save(new AuditLog(entityType, entityId, action, currentUser.currentUserId().orElse(null),
                clock.now(), toJson(before), toJson(after)));
    }

    private String toJson(Object value) {
        return value == null ? null : jsonMapper.writeValueAsString(value);
    }
}
