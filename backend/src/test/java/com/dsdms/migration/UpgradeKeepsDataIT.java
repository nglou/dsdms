package com.dsdms.migration;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Map;
import org.flywaydb.core.Flyway;
import org.flywaydb.core.api.MigrationVersion;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Proves an upgrade keeps data: migrates a fresh database with the shipped migrations only, inserts rows,
 * then migrates again with an extra test-only V999 and checks the rows are untouched.
 * Drives Flyway directly and uses its own container, so the shared test database is left alone.
 */
class UpgradeKeepsDataIT {

    private static final String SHIPPED = "classpath:db/migration";
    private static final String UPGRADE = "classpath:db/upgrade-test";

    private PostgreSQLContainer postgres;
    private DriverManagerDataSource dataSource;
    private JdbcTemplate jdbc;

    private static final String USER_SQL = "SELECT id, username, password_hash, full_name, active, must_change_password "
            + "FROM app_user ORDER BY id";
    private static final String ROLE_SQL = "SELECT user_id, role FROM user_role ORDER BY user_id, role";
    private static final String AUDIT_SQL = "SELECT id, entity_type, entity_id, action, changed_by, after::text AS after "
            + "FROM audit_log ORDER BY id";
    private static final String SESSION_SQL = "SELECT primary_id, session_id, creation_time, expiry_time, principal_name "
            + "FROM spring_session ORDER BY primary_id";

    @BeforeEach
    void start() {
        postgres = new PostgreSQLContainer("postgres:18");
        postgres.start();
        dataSource = new DriverManagerDataSource(postgres.getJdbcUrl(), postgres.getUsername(), postgres.getPassword());
        jdbc = new JdbcTemplate(dataSource);
    }

    @AfterEach
    void stop() {
        postgres.stop();
    }

    private Flyway flyway(String... locations) {
        return Flyway.configure().dataSource(dataSource).locations(locations).load();
    }

    private void seed() {
        jdbc.update("INSERT INTO app_user (username, password_hash, full_name) VALUES ('maria', 'hash-1', 'Maria Santos')");
        Long userId = jdbc.queryForObject("SELECT id FROM app_user WHERE username = 'maria'", Long.class);
        jdbc.update("INSERT INTO user_role (user_id, role) VALUES (?, 'SALES')", userId);
        jdbc.update("INSERT INTO audit_log (entity_type, entity_id, action, changed_by, after) "
                + "VALUES ('USER', ?, 'CREATE', ?, '{\"username\":\"maria\"}'::jsonb)", userId, userId);
        jdbc.update("INSERT INTO spring_session (primary_id, session_id, creation_time, last_access_time, "
                + "max_inactive_interval, expiry_time, principal_name) "
                + "VALUES ('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222', "
                + "1000, 2000, 7200, 9000, 'maria')");
    }

    @Test
    void secondMigrationKeepsExistingRows() {
        flyway(SHIPPED).migrate();
        seed();
        List<Map<String, Object>> users = jdbc.queryForList(USER_SQL);
        List<Map<String, Object>> roles = jdbc.queryForList(ROLE_SQL);
        List<Map<String, Object>> audit = jdbc.queryForList(AUDIT_SQL);
        List<Map<String, Object>> sessions = jdbc.queryForList(SESSION_SQL);
        assertThat(users).hasSize(1);
        assertThat(roles).hasSize(1);
        assertThat(audit).hasSize(1);
        assertThat(sessions).hasSize(1);

        Flyway upgraded = flyway(SHIPPED, UPGRADE);
        upgraded.migrate();

        assertThat(upgraded.info().current().getVersion()).isEqualTo(MigrationVersion.fromVersion("999"));
        assertThat(jdbc.queryForList(USER_SQL)).isEqualTo(users);
        assertThat(jdbc.queryForList(ROLE_SQL)).isEqualTo(roles);
        assertThat(jdbc.queryForList(AUDIT_SQL)).isEqualTo(audit);
        assertThat(jdbc.queryForList(SESSION_SQL)).isEqualTo(sessions);
        assertThat(jdbc.queryForObject("SELECT to_regclass('public.upgrade_probe') IS NOT NULL", Boolean.class)).isTrue();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM information_schema.columns "
                + "WHERE table_name = 'app_user' AND column_name = 'upgrade_probe'", Integer.class)).isEqualTo(1);
    }

    @Test
    void migratingTwiceIsANoOp() {
        Flyway upgraded = flyway(SHIPPED, UPGRADE);
        assertThat(upgraded.migrate().migrationsExecuted).isEqualTo(5);
        assertThat(upgraded.migrate().migrationsExecuted).isZero();
    }
}
