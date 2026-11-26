package com.dsdms.user;

import com.dsdms.audit.AuditLogRepository;
import com.dsdms.support.IntegrationTest;
import com.dsdms.support.LoginHelper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.bean.override.mockito.MockitoSpyBean;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.doThrow;

class UserUpdateRollbackIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @MockitoSpyBean AuditLogRepository auditLogs;

    @Test
    void rolledBackUpdateDoesNotEndSessionsOrChangeState() {
        users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss", Set.of(Role.MANAGEMENT), false));
        AppUser alice = users.save(new AppUser("alice", encoder.encode("Alice-Password-1"), "Alice",
                Set.of(Role.SALES), false));
        RestTestClient boss = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        RestTestClient a = LoginHelper.loggedIn(rest, "alice", "Alice-Password-1");
        int version = users.findById(alice.getId()).orElseThrow().getVersion();

        // The audit row is saved last in the update transaction, after the session deletion was scheduled.
        doThrow(new IllegalStateException("audit down")).when(auditLogs).save(any());
        boss.put().uri("/api/v1/users/" + alice.getId()).header("Content-Type", "application/json")
                .body(Map.of("fullName", "Alice", "roles", List.of("SALES", "PAYMENTS"), "active", false,
                        "version", version))
                .exchange().expectStatus().is5xxServerError();

        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk();
        AppUser after = users.findByUsername("alice").orElseThrow();
        assertThat(after.isActive()).isTrue();
        assertThat(after.getRoles()).containsExactly(Role.SALES);
    }
}
