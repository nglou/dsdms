package com.dsdms.migration;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class BaselineSchemaIT extends IntegrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void allTablesExist() {
        List<String> tables = jdbc.queryForList(
                "select table_name from information_schema.tables "
                        + "where table_schema = 'public' and table_name <> 'flyway_schema_history'",
                String.class);
        assertThat(tables).containsExactlyInAnyOrder(
                "app_user", "user_role", "audit_log", "number_sequence",
                "spring_session", "spring_session_attributes", "base_price", "customer", "customer_address", "stock_level", "stock_movement", "price_review", "app_setting", "sales_order");
    }

    @Test
    void rejectsUnknownRole() {
        jdbc.update("insert into app_user (username, password_hash, full_name) values ('role-test', 'x', 'Role Test')");
        Long id = jdbc.queryForObject("select id from app_user where username = 'role-test'", Long.class);
        try {
            assertThatThrownBy(() -> jdbc.update("insert into user_role (user_id, role) values (?, 'ADMIN')", id))
                    .isInstanceOf(DataIntegrityViolationException.class);
        } finally {
            jdbc.update("delete from app_user where id = ?", id);
        }
    }

    @Test
    void rejectsNonNormalizedUsername() {
        assertThatThrownBy(() -> jdbc.update(
                "insert into app_user (username, password_hash, full_name) values ('Admin', 'x', 'Admin')"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void flywayHistoryHasV1() {
        Integer count = jdbc.queryForObject(
                "select count(*) from flyway_schema_history where version = '1' and success", Integer.class);
        assertThat(count).isEqualTo(1);
    }
}
