package com.dsdms.order;

import com.dsdms.support.IntegrationTest;
import com.dsdms.support.LoginHelper;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import com.dsdms.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Shared seed and helpers for the order ITs. Order of a day: 2026-11-29 10:00 Manila. */
abstract class OrderITBase extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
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
        users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss Person", Set.of(Role.MANAGEMENT), false));
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        users.save(new AppUser("ivy", encoder.encode("Ivy-Password-1"), "Ivy Inventory", Set.of(Role.INVENTORY), false));
        users.save(new AppUser("dan", encoder.encode("Dan-Password-1"), "Dan Delivery", Set.of(Role.DELIVERY), false));
        users.save(new AppUser("pat", encoder.encode("Pat-Password-1"), "Pat Payments", Set.of(Role.PAYMENTS), false));
        manager = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
        inventory = LoginHelper.loggedIn(rest, "ivy", "Ivy-Password-1");
        delivery = LoginHelper.loggedIn(rest, "dan", "Dan-Password-1");
        payments = LoginHelper.loggedIn(rest, "pat", "Pat-Password-1");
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
        manager.post().uri("/api/v1/prices").header("Content-Type", "application/json")
                .body(Map.of("basePrice", price)).exchange().expectStatus().isCreated();
    }

    void receive(int litres, Object price) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("litres", litres);
        m.put("reference", "DN " + litres);
        m.put("mode", "DELIVERED");
        m.put("purchasePrice", price);
        manager.post().uri("/api/v1/stock/receipts").header("Content-Type", "application/json").body(m)
                .exchange().expectStatus().isCreated();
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
        return c.post().uri("/api/v1" + uri).header("Content-Type", "application/json").body(body).exchange();
    }

    RestTestClient.ResponseSpec put(RestTestClient c, String uri, Object body) {
        return c.put().uri("/api/v1" + uri).header("Content-Type", "application/json").body(body).exchange();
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
        return new BigDecimal(o.toString());
    }

    static long num(Object o) {
        return ((Number) o).longValue();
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
