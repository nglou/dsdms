package com.dsdms.user;

import com.dsdms.audit.AuditService;
import com.dsdms.common.AppProperties;
import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.context.TestPropertySource;
import org.springframework.transaction.PlatformTransactionManager;

import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@TestPropertySource(properties = {"app.admin.username= Boss ", "app.admin.password=Start12345"})
class AdminBootstrapIT extends IntegrationTest {

    @Autowired AdminBootstrap bootstrap;
    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired AuditService audit;
    @Autowired PlatformTransactionManager txManager;

    @Test
    void createsManagerOnEmptyDatabase() throws Exception {
        bootstrap.run(null);

        assertThat(users.count()).isEqualTo(1);
        AppUser boss = users.findByUsername("boss").orElseThrow();
        assertThat(boss.getRoles()).containsExactly(Role.MANAGEMENT);
        assertThat(boss.isMustChangePassword()).isTrue();
        assertThat(boss.isActive()).isTrue();
        assertThat(boss.getFullName()).isEqualTo("Administrator");
        assertThat(encoder.matches("Start12345", boss.getPasswordHash())).isTrue();
        assertThat(boss.getCreatedAt()).isNotNull();
        assertThat(boss.getUpdatedAt()).isNotNull();
        assertThat(boss.getCreatedBy()).isNull();

        Map<String, Object> row = jdbc.queryForMap(
                "select action, entity_id, before, after->>'username' as u, after->'roles'->>0 as r, "
                        + "(after ? 'passwordHash') as has_hash from audit_log where entity_type = 'USER'");
        assertThat(row.get("action")).isEqualTo("BOOTSTRAP");
        assertThat(row.get("entity_id")).isEqualTo(boss.getId());
        assertThat(row.get("before")).isNull();
        assertThat(row.get("u")).isEqualTo("boss");
        assertThat(row.get("r")).isEqualTo("MANAGEMENT");
        assertThat(row.get("has_hash")).isEqualTo(false);
        assertThat(jdbc.queryForObject("select count(*) from audit_log", Long.class)).isEqualTo(1L);
    }

    @Test
    void doesNothingWhenUsersExist() throws Exception {
        AppUser existing = new AppUser("boss", "known-hash", "Existing Boss", Set.of(Role.SALES), false);
        users.save(existing);

        bootstrap.run(null);

        assertThat(users.count()).isEqualTo(1);
        assertThat(users.findByUsername("boss").orElseThrow().getPasswordHash()).isEqualTo("known-hash");
        assertThat(jdbc.queryForObject("select count(*) from audit_log", Long.class)).isZero();
    }

    @Test
    void failsWithClearMessageWhenVarsMissing() {
        AdminBootstrap unconfigured = new AdminBootstrap(users, encoder, audit, new UsernameNormalizer(),
                new AppProperties(null, false, new AppProperties.Admin("", "  ")), txManager);

        assertThatThrownBy(() -> unconfigured.run(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessage("No users exist. Set DSDMS_ADMIN_USERNAME and DSDMS_ADMIN_PASSWORD "
                        + "to create the first Management user.");
        assertThat(users.count()).isZero();
    }

    @Test
    void invalidUsernameNamesTheVariable() {
        AdminBootstrap bad = new AdminBootstrap(users, encoder, audit, new UsernameNormalizer(),
                new AppProperties(null, false, new AppProperties.Admin("a!", "Start12345")), txManager);

        assertThatThrownBy(() -> bad.run(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DSDMS_ADMIN_USERNAME");
    }

    @Test
    void overLongPasswordNamesTheVariable() {
        AdminBootstrap bad = new AdminBootstrap(users, encoder, audit, new UsernameNormalizer(),
                new AppProperties(null, false, new AppProperties.Admin("boss", "x".repeat(73))), txManager);

        assertThatThrownBy(() -> bad.run(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("DSDMS_ADMIN_PASSWORD");
    }
}
