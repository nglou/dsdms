package com.dsdms.price;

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

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class PriceIT extends IntegrationTest {

    static final Instant NOW = Instant.parse("2026-11-29T01:00:00Z"); // 09:00 Manila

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
        clock.set(NOW);
    }

    private static Map<String, Object> body(Object price, String effectiveFrom, Integer version) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("basePrice", price);
        if (effectiveFrom != null) {
            m.put("effectiveFrom", effectiveFrom);
        }
        if (version != null) {
            m.put("version", version);
        }
        return m;
    }

    private RestTestClient.ResponseSpec post(RestTestClient c, Object price, String effectiveFrom) {
        return c.post().uri("/api/v1/prices").header("Content-Type", "application/json")
                .body(body(price, effectiveFrom, null)).exchange();
    }

    private RestTestClient.ResponseSpec put(RestTestClient c, long id, Object price, String effectiveFrom,
            Integer version) {
        return c.put().uri("/api/v1/prices/" + id).header("Content-Type", "application/json")
                .body(body(price, effectiveFrom, version)).exchange();
    }

    private RestTestClient.ResponseSpec delete(RestTestClient c, long id, int version) {
        return c.delete().uri("/api/v1/prices/" + id + "?version=" + version).exchange();
    }

    private Map<?, ?> create(Object price, String effectiveFrom) {
        return post(manager, price, effectiveFrom).expectStatus().isCreated()
                .expectBody(Map.class).returnResult().getResponseBody();
    }

    private void expect(RestTestClient.ResponseSpec spec, int status, String code) {
        spec.expectStatus().isEqualTo(status).expectBody().jsonPath("$.code").isEqualTo(code);
    }

    private void currentIs(RestTestClient c, double price) {
        c.get().uri("/api/v1/prices/current").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.basePrice").isEqualTo(price);
    }

    private static long id(Map<?, ?> m) {
        return ((Number) m.get("id")).longValue();
    }

    private static int version(Map<?, ?> m) {
        return ((Number) m.get("version")).intValue();
    }

    private String auditJson(String column, String action, long id) {
        return jdbc.queryForObject("SELECT " + column + "::text FROM audit_log WHERE entity_type = 'BASE_PRICE' "
                + "AND action = ? AND entity_id = ?", String.class, action, id);
    }

    @Test
    void managerSetsPriceEffectiveNow() {
        manager.post().uri("/api/v1/prices").header("Content-Type", "application/json")
                .body(Map.of("basePrice", 62.5)).exchange()
                .expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.effectiveFrom").isEqualTo("2026-11-29T01:00:00Z")
                .jsonPath("$.inForce").isEqualTo(true)
                .jsonPath("$.scheduled").isEqualTo(false)
                .jsonPath("$.createdByName").isEqualTo("Boss Person");
        currentIs(manager, 62.5);
        assertThat(jdbc.queryForObject(
                "SELECT count(*) FROM audit_log WHERE entity_type = 'BASE_PRICE' AND action = 'CREATE'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void noPriceYetIs404() {
        expect(manager.get().uri("/api/v1/prices/current").exchange(), 404, "PRICE_NOT_FOUND");
    }

    @Test
    void priceCarriesOverMidnight() {
        create(62.5, null);
        clock.set(NOW.plusSeconds(2 * 24 * 3600));
        currentIs(sales, 62.5);
    }

    @Test
    void twoChangesSameDay() {
        create(62.5, null);
        clock.set(Instant.parse("2026-11-29T06:15:00Z")); // 14:15 Manila
        create(63, null);
        currentIs(manager, 63);
        manager.get().uri("/api/v1/prices?from=2026-11-29&to=2026-11-29").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(2)
                .jsonPath("$[0].basePrice").isEqualTo(62.5)
                .jsonPath("$[1].basePrice").isEqualTo(63);
    }

    @Test
    void scheduledChangeTakesEffectOnTime() {
        create(62.5, null);
        long id = id(create(64, "2026-11-30T00:00:00+08:00"));
        currentIs(manager, 62.5);
        manager.get().uri("/api/v1/prices/scheduled").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$[0].id").isEqualTo(id).jsonPath("$[0].scheduled").isEqualTo(true)
                .jsonPath("$[0].inForce").isEqualTo(false);

        clock.set(Instant.parse("2026-11-29T15:59:59Z"));
        currentIs(manager, 62.5);
        clock.set(Instant.parse("2026-11-29T16:00:00Z"));
        currentIs(manager, 64);
        manager.get().uri("/api/v1/prices?from=2026-11-30&to=2026-11-30").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$[0].basePrice").isEqualTo(64)
                .jsonPath("$[0].inForce").isEqualTo(true).jsonPath("$[0].scheduled").isEqualTo(false);
    }

    @Test
    void listIncludesPriceInForceAtStart() {
        clock.set(Instant.parse("2026-11-25T02:00:00Z"));
        create(61, null);
        clock.set(NOW);
        manager.get().uri("/api/v1/prices?from=2026-11-29&to=2026-11-30").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(1).jsonPath("$[0].basePrice").isEqualTo(61);
    }

    @Test
    void scheduledListsFutureChangesOnly() {
        manager.get().uri("/api/v1/prices/scheduled").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(0);
        create(62.5, null);
        create(65, "2026-12-02T00:00:00+08:00");
        create(64, "2026-11-30T00:00:00+08:00");
        sales.get().uri("/api/v1/prices/scheduled").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(2)
                .jsonPath("$[0].basePrice").isEqualTo(64).jsonPath("$[0].scheduled").isEqualTo(true)
                .jsonPath("$[1].basePrice").isEqualTo(65).jsonPath("$[1].scheduled").isEqualTo(true);
        clock.set(Instant.parse("2026-11-29T16:00:00Z"));
        manager.get().uri("/api/v1/prices/scheduled").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.length()").isEqualTo(1).jsonPath("$[0].basePrice").isEqualTo(65);
    }

    @Test
    void editCannotMoveIntoPastOrNow() {
        create(62.5, null);
        Map<?, ?> scheduled = create(64, "2026-11-30T00:00:00+08:00");
        create(66, "2026-12-05T00:00:00+08:00");
        long id = id(scheduled);
        int v = version(scheduled);
        expect(put(manager, id, 64, null, v), 400, "PRICE_IN_PAST");
        expect(put(manager, id, 64, "2026-11-28T00:00:00Z", v), 400, "PRICE_IN_PAST");
        expect(put(manager, id, 64, "2026-11-29T01:00:00Z", v), 400, "PRICE_IN_PAST");
        expect(put(manager, id, 64, "2026-12-05T00:00:00+08:00", v), 409, "PRICE_TIME_TAKEN");
    }

    @Test
    void backDatingIs400() {
        expect(post(manager, 62.5, "2026-11-28T00:00:00Z"), 400, "PRICE_IN_PAST");
        expect(post(manager, 62.5, "2026-11-29T01:00:00Z"), 400, "PRICE_IN_PAST");
    }

    @Test
    void sameInstantIs409() {
        create(64, "2026-11-30T00:00:00+08:00");
        expect(post(manager, 65, "2026-11-30T00:00:00+08:00"), 409, "PRICE_TIME_TAKEN");
        create(62.5, null);
        expect(post(manager, 63, null), 409, "PRICE_TIME_TAKEN");
    }

    @Test
    void editAndDeleteOnlyWhileScheduled() {
        Map<?, ?> inForce = create(62.5, null);
        Map<?, ?> scheduled = create(64, "2026-11-30T00:00:00+08:00");
        long id = id(scheduled);

        put(manager, id, 64.25, "2026-11-30T06:00:00+08:00", version(scheduled)).expectStatus().isOk()
                .expectBody().jsonPath("$.basePrice").isEqualTo(64.25)
                .jsonPath("$.effectiveFrom").isEqualTo("2026-11-29T22:00:00Z");
        assertThat(auditJson("before", "UPDATE", id)).contains("\"basePrice\": 64.0000");
        assertThat(auditJson("after", "UPDATE", id)).contains("\"basePrice\": 64.2500");

        expect(put(manager, id(inForce), 70, "2026-12-30T00:00:00Z", version(inForce)), 409,
                "PRICE_ALREADY_EFFECTIVE");
        expect(delete(manager, id(inForce), version(inForce)), 409, "PRICE_ALREADY_EFFECTIVE");

        int v = jdbc.queryForObject("SELECT version FROM base_price WHERE id = ?", Integer.class, id);
        delete(manager, id, v).expectStatus().isNoContent();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM base_price WHERE id = ?", Integer.class, id)).isZero();
        assertThat(auditJson("before", "DELETE", id)).contains("\"basePrice\": 64.2500");
    }

    @Test
    void salesCannotSetPrice() {
        expect(post(sales, 62.5, null), 403, "FORBIDDEN");
        Map<?, ?> created = create(62.5, null);
        expect(put(sales, id(created), 63, "2026-12-30T00:00:00Z", 0), 403, "FORBIDDEN");
        expect(delete(sales, id(created), 0), 403, "FORBIDDEN");
        sales.get().uri("/api/v1/prices?from=2026-11-29&to=2026-11-29").exchange().expectStatus().isOk();
        currentIs(sales, 62.5);
    }

    @Test
    void rejectsFiveDecimals() {
        expect(post(manager, 62.12345, null), 400, "VALIDATION_FAILED");
        expect(post(manager, 0, null), 400, "VALIDATION_FAILED");
        expect(post(manager, -1, null), 400, "VALIDATION_FAILED");
        expect(post(manager, 10000, null), 400, "VALIDATION_FAILED");
        expect(post(manager, 99999999.9999, null), 400, "VALIDATION_FAILED");
        post(manager, 9999.9999, null).expectStatus().isCreated();
    }

    @Test
    void staleVersionIs409() {
        Map<?, ?> scheduled = create(64, "2026-11-30T00:00:00+08:00");
        long id = id(scheduled);
        int v = version(scheduled);
        put(manager, id, 65, "2026-11-30T00:00:00+08:00", v).expectStatus().isOk();
        expect(put(manager, id, 66, "2026-11-30T00:00:00+08:00", v), 409, "STALE_VERSION");
        expect(delete(manager, id, v), 409, "STALE_VERSION");
    }

    @Test
    void listRangeTooLongIs400() {
        expect(manager.get().uri("/api/v1/prices?from=2026-01-01&to=2026-12-31").exchange(), 400, "VALIDATION_FAILED");
        expect(manager.get().uri("/api/v1/prices?from=2026-11-30&to=2026-11-29").exchange(), 400, "VALIDATION_FAILED");
        manager.get().uri("/api/v1/prices?from=2026-09-01&to=2026-12-01").exchange().expectStatus().isOk(); // 92 days
    }
}
