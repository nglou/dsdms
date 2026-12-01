package com.dsdms.audit;

import com.dsdms.support.IntegrationTest;
import com.dsdms.support.LoginHelper;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import com.dsdms.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.util.Set;

class AuditApiIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    RestTestClient manager;
    RestTestClient sales;
    long bossId;

    @BeforeEach
    void seed() {
        bossId = users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss Person",
                Set.of(Role.MANAGEMENT), false)).getId();
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        manager = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
    }

    private void row(String type, long id, String action, Long by, String at, String before, String after) {
        jdbc.update("INSERT INTO audit_log (entity_type, entity_id, action, changed_by, changed_at, before, after) "
                + "VALUES (?, ?, ?, ?, ?::timestamptz, ?::jsonb, ?::jsonb)", type, id, action, by, at, before, after);
    }

    @Test
    void filtersByTypeAndDate() {
        row("CUSTOMER", 7, "CREATE", bossId, "2026-03-10T01:00:00Z", null, "{\"name\":\"A\"}");
        row("CUSTOMER", 7, "UPDATE", bossId, "2026-03-12T01:00:00Z", "{\"name\":\"A\"}", "{\"name\":\"B\"}");
        row("SALES_ORDER", 9, "CREATE", bossId, "2026-03-12T02:00:00Z", null, "{\"qty\":5}");
        // 2026-03-11T16:30Z is 2026-03-12 00:30 in Manila
        row("CUSTOMER", 8, "CREATE", bossId, "2026-03-11T16:30:00Z", null, "{\"name\":\"C\"}");

        manager.get().uri("/api/v1/audit?entityType=CUSTOMER").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(3)
                .jsonPath("$.content[0].action").isEqualTo("UPDATE");
        manager.get().uri("/api/v1/audit?entityType=CUSTOMER&entityId=7").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(2);
        manager.get().uri("/api/v1/audit?entityId=9").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1);
        manager.get().uri("/api/v1/audit?from=2026-03-12&to=2026-03-12").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(3);
        manager.get().uri("/api/v1/audit?entityType=CUSTOMER&to=2026-03-11").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1);
        manager.get().uri("/api/v1/audit?entityType=CUSTOMER&size=1&page=1").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.content.length()").isEqualTo(1)
                .jsonPath("$.totalElements").isEqualTo(3);
        manager.get().uri("/api/v1/audit?entityType=NOPE").exchange().expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void salesGets403() {
        sales.get().uri("/api/v1/audit").exchange().expectStatus().isForbidden();
    }

    @Test
    void includesChangedByName() {
        row("APP_SETTING", 1, "UPDATE", bossId, "2026-03-12T01:00:00Z", "{\"value\":\"0\"}", "{\"value\":\"5\"}");
        row("APP_SETTING", 1, "UPDATE", null, "2026-03-12T02:00:00Z", null, "{\"value\":\"6\"}");
        manager.get().uri("/api/v1/audit?entityType=APP_SETTING").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.content[1].changedByName").isEqualTo("Boss Person")
                .jsonPath("$.content[1].before.value").isEqualTo("0")
                .jsonPath("$.content[1].after.value").isEqualTo("5")
                .jsonPath("$.content[0].changedByName").isEmpty();
    }
}
