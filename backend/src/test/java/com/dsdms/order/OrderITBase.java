package com.dsdms.order;

import com.dsdms.support.IntegrationTest;
import com.dsdms.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import com.dsdms.support.Api;

/** Shared seed and helpers for the order ITs. Order of a day: 2026-11-29 10:00 Manila. */
abstract class OrderITBase extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;

    RestTestClient manager;
    RestTestClient sales;
    RestTestClient inventory;
    RestTestClient delivery;
    RestTestClient payments;

    long customerId;
    long addressId;

    @BeforeEach
    void seedBase() {
        clock.set(Instant.parse("2026-11-29T02:00:00Z"));
        manager = seedUser("boss", "Boss Person", Role.MANAGEMENT);
        sales = seedUser("sally", "Sally Sales", Role.SALES);
        inventory = seedUser("ivy", "Ivy Inventory", Role.INVENTORY);
        delivery = seedUser("dan", "Dan Delivery", Role.DELIVERY);
        payments = seedUser("pat", "Pat Payments", Role.PAYMENTS);
    }

    /** Customer adjustment -0.5, price 62.5, 10,000 L received at 58, the review closed with Keep, tolerance 0. */
    void baseline() {
        long[] c = newCustomer("-0.5");
        customerId = c[0];
        addressId = c[1];
        setPrice(62.5);
        receive(10000, 58);
        manager.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isOk();
    }

    void tick() {
        clock.set(clock.instant().plusSeconds(60));
    }

    /** @return {customerId, addressId} */
    long[] newCustomer(String adjustment) {
        Map<?, ?> c = manager.post().uri("/api/v1/customers").header("Content-Type", "application/json")
                .body(Map.of("name", "Acme Haulage", "defaultPaymentTerm", "COD",
                        "addresses", List.of(Map.of("label", "Yard", "address", "1 Port Road"))))
                .exchange().expectStatus().isCreated().expectBody(Map.class).returnResult().getResponseBody();
        long id = num(c.get("id"));
        long addr = num(((Map<?, ?>) ((List<?>) c.get("addresses")).get(0)).get("id"));
        if (!"0".equals(adjustment)) {
            manager.put().uri("/api/v1/customers/" + id + "/price-adjustment").header("Content-Type", "application/json")
                    .body(Map.of("priceAdjustment", new java.math.BigDecimal(adjustment), "version", num(c.get("version"))))
                    .exchange().expectStatus().isOk();
        }
        return new long[] {id, addr};
    }

    void setPrice(Object price) {
        tick();
        Api.setPrice(manager, price);
    }

    void receive(int litres, Object price) {
        Api.receive(manager, litres, price, "DN " + litres);
    }

    void stockAt(int onHand, int committed) {
        jdbc.update("UPDATE stock_level SET on_hand = ?, committed = ?", onHand, committed);
    }

    Map<String, Object> body(int litres) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("customerId", customerId);
        m.put("deliveryAddressId", addressId);
        m.put("quantityLitres", litres);
        m.put("requestedDeliveryDate", "2026-12-02");
        m.put("paymentTerm", "COD");
        m.put("expectedPaymentMethod", "CASH");
        m.put("invoiceRequested", false);
        return m;
    }

    RestTestClient.ResponseSpec post(RestTestClient c, String uri, Object body) {
        return Api.post(c, "/api/v1" + uri, body);
    }

    RestTestClient.ResponseSpec put(RestTestClient c, String uri, Object body) {
        return Api.put(c, "/api/v1" + uri, body);
    }

    Map<?, ?> json(RestTestClient.ResponseSpec r) {
        return r.expectBody(Map.class).returnResult().getResponseBody();
    }

    /** Creates a NEW order and returns the response body. */
    Map<?, ?> newOrder(int litres) {
        return json(post(sales, "/orders", body(litres)).expectStatus().isCreated());
    }

    Map<String, Object> confirmBody(Object expectedPrice, Object version) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("expectedUnitPrice", expectedPrice);
        m.put("version", version);
        return m;
    }

    RestTestClient.ResponseSpec confirm(RestTestClient c, Map<?, ?> order, Object expectedPrice) {
        return post(c, "/orders/" + order.get("id") + "/confirm", confirmBody(expectedPrice, order.get("version")));
    }

    /** Creates a NEW order and confirms it as {@code c}; returns the confirmed order. */
    Map<?, ?> confirmedOrder(RestTestClient c, int litres, Object expectedPrice) {
        Map<?, ?> o = newOrder(litres);
        return json(confirm(c, o, expectedPrice).expectStatus().isOk());
    }

    /** JSON numbers come back as doubles, so compare decimals by value. */
    static BigDecimal dec(Object o) {
        return Api.dec(o);
    }

    static long num(Object o) {
        return Api.num(o);
    }

    int committed() {
        return jdbc.queryForObject("SELECT committed FROM stock_level", Integer.class);
    }

    int reviewRemaining() {
        return jdbc.queryForObject("SELECT old_price_litres_remaining FROM price_review ORDER BY id DESC LIMIT 1",
                Integer.class);
    }

    void tolerance(int litres) {
        jdbc.update("UPDATE app_setting SET value = ? WHERE key = 'oversell_tolerance_litres'", Integer.toString(litres));
    }
}
