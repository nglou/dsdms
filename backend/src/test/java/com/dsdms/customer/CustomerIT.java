package com.dsdms.customer;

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
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class CustomerIT extends IntegrationTest {

    static final Instant NOW = Instant.parse("2026-11-29T01:00:00Z");

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    RestTestClient manager;
    RestTestClient sales;
    RestTestClient inventory;

    @BeforeEach
    void seed() {
        users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss Person", Set.of(Role.MANAGEMENT), false));
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        users.save(new AppUser("ivan", encoder.encode("Ivan-Password-1"), "Ivan Inventory", Set.of(Role.INVENTORY), false));
        manager = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
        inventory = LoginHelper.loggedIn(rest, "ivan", "Ivan-Password-1");
        clock.set(NOW);
    }

    private static Map<String, Object> address(String label) {
        Map<String, Object> a = new LinkedHashMap<>();
        a.put("label", label);
        a.put("address", label + " Street, Cebu");
        return a;
    }

    private static Map<String, Object> customer(String name, String phone, Object... extra) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("name", name);
        m.put("phone", phone);
        m.put("defaultPaymentTerm", "COD");
        m.put("addresses", List.of(address("Depot")));
        for (int i = 0; i < extra.length; i += 2) {
            m.put((String) extra[i], extra[i + 1]);
        }
        return m;
    }

    private RestTestClient.ResponseSpec post(RestTestClient c, String uri, Object body) {
        return c.post().uri(uri).header("Content-Type", "application/json").body(body).exchange();
    }

    private RestTestClient.ResponseSpec put(RestTestClient c, String uri, Object body) {
        return c.put().uri(uri).header("Content-Type", "application/json").body(body).exchange();
    }

    private Map<?, ?> create(String name, String phone) {
        return post(sales, "/api/v1/customers", customer(name, phone)).expectStatus().isCreated()
                .expectBody(Map.class).returnResult().getResponseBody();
    }

    private void expect(RestTestClient.ResponseSpec spec, int status, String code) {
        spec.expectStatus().isEqualTo(status).expectBody().jsonPath("$.code").isEqualTo(code);
    }

    private static long id(Map<?, ?> m) {
        return ((Number) m.get("id")).longValue();
    }

    private static long firstAddressId(Map<?, ?> customer) {
        return id((Map<?, ?>) ((List<?>) customer.get("addresses")).getFirst());
    }

    private int auditCount(String type, String action) {
        return jdbc.queryForObject("SELECT count(*) FROM audit_log WHERE entity_type = ? AND action = ?",
                Integer.class, type, action);
    }

    @Test
    void salesCreatesCustomerWithAddress() {
        post(sales, "/api/v1/customers", customer("Acme Haulers", "0917111")).expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.code").value(c -> assertThat((String) c).matches("C-\\d{5}"))
                .jsonPath("$.priceAdjustment").isEqualTo(0)
                .jsonPath("$.active").isEqualTo(true)
                .jsonPath("$.addresses.length()").isEqualTo(1)
                .jsonPath("$.addresses[0].active").isEqualTo(true);
        assertThat(auditCount("CUSTOMER", "CREATE")).isEqualTo(1);
        assertThat(auditCount("CUSTOMER_ADDRESS", "CREATE")).isEqualTo(1);
    }

    @Test
    void createWithoutAddressIs400() {
        Map<String, Object> body = customer("No Address", "0917");
        body.put("addresses", List.of());
        expect(post(sales, "/api/v1/customers", body), 400, "VALIDATION_FAILED");
        body.remove("addresses");
        expect(post(sales, "/api/v1/customers", body), 400, "VALIDATION_FAILED");
    }

    @Test
    void postpaidWithoutDaysIs400() {
        expect(post(sales, "/api/v1/customers", customer("P", "1", "defaultPaymentTerm", "POSTPAID")),
                400, "POSTPAID_DAYS_REQUIRED");
        expect(post(sales, "/api/v1/customers", customer("P", "1", "defaultPostpaidDays", 30)),
                400, "POSTPAID_DAYS_REQUIRED");
        post(sales, "/api/v1/customers",
                customer("P", "1", "defaultPaymentTerm", "POSTPAID", "defaultPostpaidDays", 30))
                .expectStatus().isCreated().expectBody().jsonPath("$.defaultPostpaidDays").isEqualTo(30);
    }

    @Test
    void salesCannotSetAdjustment() {
        Map<?, ?> c = create("Acme", "0917");
        String uri = "/api/v1/customers/" + id(c) + "/price-adjustment";
        expect(put(sales, uri, Map.of("priceAdjustment", -0.5, "version", 0)), 403, "FORBIDDEN");
        put(manager, uri, Map.of("priceAdjustment", -0.5, "version", 0)).expectStatus().isOk()
                .expectBody().jsonPath("$.priceAdjustment").isEqualTo(-0.5);
        assertThat(auditCount("CUSTOMER", "ADJUSTMENT")).isEqualTo(1);
        expect(put(manager, uri, Map.of("priceAdjustment", 0.12345, "version", 1)), 400, "VALIDATION_FAILED");
        expect(put(manager, uri, Map.of("priceAdjustment", 10000, "version", 1)), 400, "VALIDATION_FAILED");
        expect(put(manager, uri, Map.of("priceAdjustment", -10000, "version", 1)), 400, "VALIDATION_FAILED");
        expect(put(manager, uri, Map.of("priceAdjustment", 1, "version", 0)), 409, "STALE_VERSION");
    }

    @Test
    void updateIgnoresAdjustmentAndAddresses() {
        Map<?, ?> c = create("Acme", "0917");
        Map<String, Object> body = customer("Acme Renamed", "0918", "priceAdjustment", 5, "version", 0);
        body.put("addresses", List.of(address("Other"), address("Third")));
        put(sales, "/api/v1/customers/" + id(c), body).expectStatus().isOk()
                .expectBody()
                .jsonPath("$.name").isEqualTo("Acme Renamed")
                .jsonPath("$.priceAdjustment").isEqualTo(0)
                .jsonPath("$.addresses.length()").isEqualTo(1)
                .jsonPath("$.active").isEqualTo(true);
        assertThat(auditCount("CUSTOMER", "UPDATE")).isEqualTo(1);
        expect(put(sales, "/api/v1/customers/" + id(c), body), 409, "STALE_VERSION");
        body.remove("version");
        expect(put(sales, "/api/v1/customers/" + id(c), body), 400, "VALIDATION_FAILED");
    }

    @Test
    void searchMatchesNameCodeAndPhone() {
        create("Acme Haulers", "0912000");
        Map<?, ?> second = create("Bravo Freight", "0913000");
        create("Cargo Co", "0917555");
        String code = (String) second.get("code");

        names(sales, "q=acme", "Acme Haulers");
        names(sales, "q=" + code.toLowerCase(), "Bravo Freight");
        names(sales, "q=0917", "Cargo Co");
        names(sales, "", "Acme Haulers", "Bravo Freight", "Cargo Co");

        put(sales, "/api/v1/customers/" + id(second), customer("Bravo Freight", "0913000", "active", false,
                "version", 0)).expectStatus().isOk();
        names(sales, "active=false", "Bravo Freight");
        names(sales, "active=true", "Acme Haulers", "Cargo Co");
        names(sales, "term=POSTPAID");
        sales.get().uri("/api/v1/customers?size=2").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.content.length()").isEqualTo(2)
                .jsonPath("$.totalElements").isEqualTo(3).jsonPath("$.size").isEqualTo(2);
    }

    private void names(RestTestClient c, String query, String... expected) {
        var body = c.get().uri("/api/v1/customers?" + query).exchange().expectStatus().isOk()
                .expectBody(Map.class).returnResult().getResponseBody();
        List<?> content = (List<?>) body.get("content");
        List<String> actual = content.stream().map(o -> (String) ((Map<?, ?>) o).get("name")).toList();
        assertThat(actual).containsExactly(expected);
    }

    @Test
    void inventoryCannotListCustomers() {
        expect(inventory.get().uri("/api/v1/customers").exchange(), 403, "FORBIDDEN");
        expect(post(inventory, "/api/v1/customers", customer("X", "1")), 403, "FORBIDDEN");
    }

    @Test
    void addressOfAnotherCustomerIs404() {
        Map<?, ?> a = create("Acme", "1");
        Map<?, ?> b = create("Bravo", "2");
        long addrOfA = firstAddressId(a);
        Map<String, Object> body = address("Changed");
        body.put("version", 0);
        expect(put(sales, "/api/v1/customers/" + id(b) + "/addresses/" + addrOfA, body), 404, "ADDRESS_NOT_FOUND");
        expect(post(sales, "/api/v1/customers/999999/addresses", address("X")), 404, "CUSTOMER_NOT_FOUND");
        put(sales, "/api/v1/customers/" + id(a) + "/addresses/" + addrOfA, body).expectStatus().isOk()
                .expectBody().jsonPath("$.label").isEqualTo("Changed").jsonPath("$.version").isEqualTo(1);
        assertThat(auditCount("CUSTOMER_ADDRESS", "UPDATE")).isEqualTo(1);
    }

    @Test
    void addAndDeactivateAddress() {
        Map<?, ?> a = create("Acme", "1");
        post(sales, "/api/v1/customers/" + id(a) + "/addresses", address("Branch")).expectStatus().isCreated()
                .expectBody().jsonPath("$.active").isEqualTo(true);
        Map<String, Object> body = address("Depot");
        body.put("active", false);
        body.put("version", 0);
        put(sales, "/api/v1/customers/" + id(a) + "/addresses/" + firstAddressId(a), body).expectStatus().isOk();
        sales.get().uri("/api/v1/customers/" + id(a)).exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.addresses[0].label").isEqualTo("Branch")
                .jsonPath("$.addresses[1].active").isEqualTo(false);
    }

    @Test
    void quoteAddsAdjustment() {
        Map<?, ?> c = create("Acme", "1");
        String quote = "/api/v1/customers/" + id(c) + "/quote";
        expect(sales.get().uri(quote).exchange(), 409, "NO_BASE_PRICE");
        post(manager, "/api/v1/prices", Map.of("basePrice", 62.5)).expectStatus().isCreated();
        put(manager, "/api/v1/customers/" + id(c) + "/price-adjustment",
                Map.of("priceAdjustment", -0.5, "version", 0)).expectStatus().isOk();
        sales.get().uri(quote).exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.basePrice").isEqualTo(62.5)
                .jsonPath("$.priceAdjustment").isEqualTo(-0.5)
                .jsonPath("$.unitPrice").isEqualTo(62.0)
                .jsonPath("$.priceEffectiveFrom").isEqualTo("2026-11-29T01:00:00Z");
        expect(sales.get().uri("/api/v1/customers/999999/quote").exchange(), 404, "CUSTOMER_NOT_FOUND");
    }
}
