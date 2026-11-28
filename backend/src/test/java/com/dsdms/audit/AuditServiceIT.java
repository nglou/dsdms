package com.dsdms.audit;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class AuditServiceIT extends IntegrationTest {

    @Autowired AuditService auditService;
    @Autowired TransactionTemplate tx;
    @Autowired JdbcTemplate jdbc;

    @Test
    void recordsBeforeAndAfterAsJson() {
        tx.executeWithoutResult(s ->
                auditService.record("TEST", 1L, "UPDATE", Map.of("a", 1), Map.of("a", 2)));

        Map<String, Object> row = jdbc.queryForMap(
                "select before->>'a' as b, after->>'a' as a, changed_by, changed_at from audit_log "
                        + "where entity_type = 'TEST' and entity_id = 1");
        assertThat(row.get("a")).isEqualTo("2");
        assertThat(row.get("b")).isEqualTo("1");
        assertThat(row.get("changed_by")).isNull();
        assertThat(row.get("changed_at")).isNotNull();
    }

    @Test
    void requiresTransaction() {
        assertThatThrownBy(() -> auditService.record("TEST", 2L, "CREATE", null, Map.of("a", 1)))
                .isInstanceOf(IllegalTransactionStateException.class);
    }
}
