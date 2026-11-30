package com.dsdms.setting;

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

import java.util.HashMap;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class SettingIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    RestTestClient manager;
    RestTestClient sales;

    @BeforeEach
    void seed() {
        users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss Person", Set.of(Role.MANAGEMENT), false));
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        manager = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
    }

    private RestTestClient.ResponseSpec put(RestTestClient c, Object litres, Object version) {
        Map<String, Object> body = new HashMap<>();
        body.put("litres", litres);
        body.put("version", version);
        return c.put().uri("/api/v1/settings/oversell-tolerance").header("Content-Type", "application/json")
                .body(body).exchange();
    }

    @Test
    void toleranceDefaultsToZero() {
        sales.get().uri("/api/v1/settings/oversell-tolerance").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.litres").isEqualTo(0).jsonPath("$.version").isEqualTo(0);
    }

    @Test
    void managerSetsTolerance() {
        put(manager, 500, 0).expectStatus().isOk().expectBody()
                .jsonPath("$.litres").isEqualTo(500).jsonPath("$.version").isEqualTo(1);
        manager.get().uri("/api/v1/settings/oversell-tolerance").exchange().expectBody()
                .jsonPath("$.litres").isEqualTo(500);
        Map<String, Object> row = jdbc.queryForMap("SELECT before->>'oversellToleranceLitres' AS b, "
                + "after->>'oversellToleranceLitres' AS a FROM audit_log WHERE entity_type = 'APP_SETTING' "
                + "AND action = 'UPDATE'");
        assertThat(row.get("b")).isEqualTo("0");
        assertThat(row.get("a")).isEqualTo("500");
    }

    @Test
    void staleVersionIs409() {
        put(manager, 500, 0).expectStatus().isOk();
        put(manager, 600, 0).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("STALE_VERSION");
    }

    @Test
    void salesCannotSetTolerance() {
        put(sales, 500, 0).expectStatus().isForbidden();
    }

    @Test
    void negativeToleranceIs400() {
        put(manager, -1, 0).expectStatus().isBadRequest();
        put(manager, 1000001, 0).expectStatus().isBadRequest();
    }
}
