package com.dsdms.dashboard;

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

import java.math.BigDecimal;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class DashboardIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    RestTestClient manager;
    RestTestClient sales;
    RestTestClient inventory;
    RestTestClient delivery;

    long customerId;
    long addressId;

    @BeforeEach
    void seed() {
        clock.set(Instant.parse("2026-11-29T02:00:00Z"));
        users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss Person", Set.of(Role.MANAGEMENT), false));
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        users.save(new AppUser("ivy", encoder.encode("Ivy-Password-1"), "Ivy Inventory", Set.of(Role.INVENTORY), false));
        users.save(new AppUser("dan", encoder.encode("Dan-Password-1"), "Dan Delivery", Set.of(Role.DELIVERY), false));
        manager = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
        inventory = LoginHelper.loggedIn(rest, "ivy", "Ivy-Password-1");
        delivery = LoginHelper.loggedIn(rest, "dan", "Dan-Password-1");
        Map<?, ?> c = post(manager, "/customers", Map.of("name", "Acme Haulage", "defaultPaymentTerm", "COD",
                "addresses", List.of(Map.of("label", "Yard", "address", "1 Port Road")))).expectStatus().isCreated()
                .expectBody(Map.class).returnResult().getResponseBody();
        customerId = ((Number) c.get("id")).longValue();
        addressId = ((Number) ((Map<?, ?>) ((List<?>) c.get("addresses")).get(0)).get("id")).longValue();
    }

    // ---- helpers

    private RestTestClient.ResponseSpec post(RestTestClient c, String uri, Object body) {
        return c.post().uri("/api/v1" + uri).header("Content-Type", "application/json").body(body).exchange();
    }

    private void tick() {
        clock.set(clock.instant().plusSeconds(60));
    }

    private void setPrice(Object price) {
        tick();
        post(manager, "/prices", Map.of("basePrice", price)).expectStatus().isCreated();
    }

    private void receive(int litres, Object price) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("litres", litres);
        m.put("reference", "DN " + litres);
        m.put("mode", "DELIVERED");
        m.put("purchasePrice", price);
        post(manager, "/stock/receipts", m).expectStatus().isCreated();
    }

    private Map<?, ?> newOrder(RestTestClient c, int litres, boolean submit) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("customerId", customerId);
        m.put("deliveryAddressId", addressId);
        m.put("quantityLitres", litres);
        m.put("requestedDeliveryDate", "2026-12-02");
        m.put("paymentTerm", "COD");
        m.put("expectedPaymentMethod", "CASH");
        m.put("invoiceRequested", false);
        m.put("submit", submit);
        return post(c, "/orders", m).expectStatus().isCreated().expectBody(Map.class).returnResult().getResponseBody();
    }

    private Map<?, ?> dashboard(RestTestClient c) {
        return c.get().uri("/api/v1/dashboard").exchange().expectStatus().isOk()
                .expectBody(Map.class).returnResult().getResponseBody();
    }

    private static BigDecimal dec(Object o) {
        return new BigDecimal(o.toString());
    }

    /** Price 62.5, 10,000 L received at 58 (opens a price review). */
    private void priceAndStock() {
        setPrice(62.5);
        receive(10000, 58);
    }

    // ---- tests

    @Test
    void managerSeesAllTilesWithCost() {
        priceAndStock();
        Map<?, ?> d = dashboard(manager);
        assertThat(d.get("today")).isEqualTo("2026-11-29");
        Map<?, ?> price = (Map<?, ?>) d.get("price");
        assertThat(dec(price.get("current"))).isEqualByComparingTo("62.5");
        assertThat(dec(price.get("avgCost"))).isEqualByComparingTo("58");
        assertThat(dec(price.get("margin"))).isEqualByComparingTo("4.5");
        assertThat(price.get("nextPrice")).isNull();
        assertThat(dec(((Map<?, ?>) d.get("stock")).get("avgCost"))).isEqualByComparingTo("58");
        assertThat(d.get("priceReview")).isNotNull();
        assertThat(d.get("awaitingApproval")).isEqualTo(0);
        assertThat(d.get("ordersToday")).isNotNull();
        assertThat(d.get("alerts")).isNotNull();
        assertThat(d.get("myOpenNewOrders")).isNull();
    }

    @Test
    void salesSeesNoCostNoReview() {
        priceAndStock();
        Map<?, ?> d = dashboard(sales);
        Map<?, ?> price = (Map<?, ?>) d.get("price");
        assertThat(dec(price.get("current"))).isEqualByComparingTo("62.5");
        assertThat(price.get("avgCost")).isNull();
        assertThat(price.get("margin")).isNull();
        Map<?, ?> stock = (Map<?, ?>) d.get("stock");
        assertThat(stock.get("onHand")).isEqualTo(10000);
        assertThat(stock.get("avgCost")).isNull();
        assertThat(stock.get("stockValue")).isNull();
        assertThat(d.get("priceReview")).isNull();
        assertThat(d.get("awaitingApproval")).isNull();
        assertThat(d.get("ordersToday")).isNotNull();
        assertThat(d.get("alerts")).isNull();
    }

    @Test
    void deliverySeesOnlyPriceAndStock() {
        priceAndStock();
        Map<?, ?> d = dashboard(delivery);
        assertThat(d.get("price")).isNotNull();
        assertThat(d.get("stock")).isNotNull();
        assertThat(((Map<?, ?>) d.get("price")).get("avgCost")).isNull();
        assertThat(d.get("priceReview")).isNull();
        assertThat(d.get("awaitingApproval")).isNull();
        assertThat(d.get("ordersToday")).isNull();
        assertThat(d.get("myOpenNewOrders")).isNull();
        assertThat(d.get("alerts")).isNull();
    }

    @Test
    void inventorySeesAlertsButNoCost() {
        priceAndStock();
        post(inventory, "/stock/adjustments", Map.of("deltaLitres", -10, "reason", "Spillage")).expectStatus().isCreated();
        Map<?, ?> d = dashboard(inventory);
        Map<?, ?> alerts = (Map<?, ?>) d.get("alerts");
        assertThat(alerts.get("stockAdjustmentsToday")).isEqualTo(1);
        assertThat(alerts.get("recountNeeded")).isEqualTo(false);
        assertThat(alerts.get("oversold")).isEqualTo(0);
        assertThat(((Map<?, ?>) d.get("price")).get("avgCost")).isNull();
        assertThat(d.get("ordersToday")).isNull();
        assertThat(d.get("priceReview")).isNull();
    }

    @Test
    void salesSeesOwnOpenOrders() {
        priceAndStock();
        newOrder(sales, 100, false);
        newOrder(sales, 12_000, true);
        newOrder(manager, 100, false);
        Map<?, ?> d = dashboard(sales);
        assertThat(d.get("myOpenNewOrders")).isEqualTo(2);
        assertThat(dashboard(manager).get("myOpenNewOrders")).isNull();
    }

    @Test
    void ordersTodayUsesManilaDate() {
        clock.set(Instant.parse("2026-11-28T16:00:00Z"));
        priceAndStock();
        clock.set(Instant.parse("2026-11-28T15:30:00Z"));
        newOrder(sales, 100, false); // 23:30 on the 28th in Manila
        clock.set(Instant.parse("2026-11-28T16:30:00Z"));
        newOrder(sales, 100, false); // 00:30 on the 29th in Manila
        clock.set(Instant.parse("2026-11-29T02:00:00Z"));
        Map<?, ?> d = dashboard(sales);
        assertThat(d.get("today")).isEqualTo("2026-11-29");
        Map<?, ?> today = (Map<?, ?>) d.get("ordersToday");
        assertThat(today.get("newCount")).isEqualTo(1);
        assertThat(today.get("awaitingApproval")).isEqualTo(0);
    }

    @Test
    void noPriceYetGivesNull() {
        Map<?, ?> d = dashboard(manager);
        Map<?, ?> price = (Map<?, ?>) d.get("price");
        assertThat(price.get("current")).isNull();
        assertThat(price.get("since")).isNull();
        assertThat(price.get("margin")).isNull();
        assertThat(d.get("priceReview")).isNull();
    }

    @Test
    void scheduledPriceShownAsNext() {
        setPrice(62.5);
        post(manager, "/prices", Map.of("basePrice", 64, "effectiveFrom", "2026-12-05T00:00:00Z")).expectStatus().isCreated();
        Map<?, ?> price = (Map<?, ?>) dashboard(sales).get("price");
        assertThat(dec(price.get("nextPrice"))).isEqualByComparingTo("64");
        assertThat(price.get("nextFrom")).isEqualTo("2026-12-05T00:00:00Z");
    }

    @Test
    void reviewShownAfterReceipt() {
        setPrice(62.5);
        assertThat(dashboard(manager).get("priceReview")).isNull();
        receive(10000, 58);
        Map<?, ?> review = (Map<?, ?>) dashboard(manager).get("priceReview");
        assertThat(review.get("receiptReference")).isEqualTo("DN 10000");
        assertThat(dec(review.get("avgCostNow"))).isEqualByComparingTo("58");
        post(manager, "/prices/review/keep", Map.of()).expectStatus().isOk();
        assertThat(dashboard(manager).get("priceReview")).isNull();
    }

    @Test
    void awaitingApprovalCount() {
        priceAndStock();
        post(manager, "/prices/review/keep", Map.of()).expectStatus().isOk();
        newOrder(sales, 12_000, true);
        newOrder(sales, 13_000, true);
        newOrder(sales, 100, false);
        Map<?, ?> d = dashboard(manager);
        assertThat(d.get("awaitingApproval")).isEqualTo(2);
        Map<?, ?> today = (Map<?, ?>) d.get("ordersToday");
        assertThat(today.get("awaitingApproval")).isEqualTo(2);
        assertThat(today.get("newCount")).isEqualTo(1);
    }

    @Test
    void oversoldAndRecountFromStock() {
        priceAndStock();
        jdbc.update("UPDATE stock_level SET on_hand = 100, committed = 350");
        Map<?, ?> alerts = (Map<?, ?>) dashboard(manager).get("alerts");
        assertThat(alerts.get("oversold")).isEqualTo(250);
        jdbc.update("UPDATE stock_level SET on_hand = -5, committed = 0");
        assertThat(((Map<?, ?>) dashboard(inventory).get("alerts")).get("recountNeeded")).isEqualTo(true);
    }

    @Test
    void signedOutIsRejected() {
        rest.get().uri("/api/v1/dashboard").exchange().expectStatus().isUnauthorized();
    }
}
