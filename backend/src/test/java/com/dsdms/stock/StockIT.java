package com.dsdms.stock;

import com.dsdms.stock.dto.StockResponse;
import com.dsdms.stock.dto.VerifyResponse;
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
import org.springframework.transaction.support.TransactionTemplate;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class StockIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired StockService stock;
    @Autowired TransactionTemplate tx;

    RestTestClient manager;
    RestTestClient inventory;
    RestTestClient sales;

    @BeforeEach
    void seed() {
        users.save(new AppUser("boss", encoder.encode("Boss-Password-1"), "Boss Person", Set.of(Role.MANAGEMENT), false));
        users.save(new AppUser("ivy", encoder.encode("Ivy-Password-1"), "Ivy Inventory", Set.of(Role.INVENTORY), false));
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        manager = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
        inventory = LoginHelper.loggedIn(rest, "ivy", "Ivy-Password-1");
        sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
        // stock_movement.order_id references sales_order, and the service-level tests below use order 1.
        jdbc.update("INSERT INTO customer (code, name, default_payment_term) VALUES ('C-STOCK', 'Stock Test', 'COD')");
        jdbc.update("INSERT INTO customer_address (customer_id, label, address) SELECT id, 'Yard', '1 Road' FROM customer");
        jdbc.update("INSERT INTO sales_order (order_no, customer_id, delivery_address_id, quantity_litres, "
                + "requested_delivery_date, payment_term, expected_payment_method) "
                + "SELECT 'SO-STOCK-0001', c.id, a.id, 1, current_date, 'COD', 'CASH' FROM customer c, customer_address a");
    }

    // ---- helpers

    private static Map<String, Object> receipt(Integer litres, String ref, String mode, Object price, Object pickup) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("litres", litres);
        if (ref != null) m.put("reference", ref);
        m.put("mode", mode);
        if (price != null) m.put("purchasePrice", price);
        if (pickup != null) m.put("pickupCost", pickup);
        return m;
    }

    private RestTestClient.ResponseSpec postReceipt(RestTestClient c, Map<String, Object> body) {
        return c.post().uri("/api/v1/stock/receipts").header("Content-Type", "application/json").body(body).exchange();
    }

    private Map<?, ?> receive(int litres, Object price) {
        return postReceipt(manager, receipt(litres, "DN 1", "DELIVERED", price, null))
                .expectStatus().isCreated().expectBody(Map.class).returnResult().getResponseBody();
    }

    private RestTestClient.ResponseSpec postAdjust(RestTestClient c, Map<String, Object> body) {
        return c.post().uri("/api/v1/stock/adjustments").header("Content-Type", "application/json").body(body).exchange();
    }

    private void adjustDelta(int delta) {
        postAdjust(manager, Map.of("deltaLitres", delta, "reason", "Test")).expectStatus().isCreated();
    }

    private void costReset(Object avg) {
        manager.post().uri("/api/v1/stock/cost-reset").header("Content-Type", "application/json")
                .body(Map.of("avgCost", avg, "reason", "Go-live")).exchange().expectStatus().isOk();
    }

    private RestTestClient.BodyContentSpec stockAs(RestTestClient c) {
        return c.get().uri("/api/v1/stock").exchange().expectStatus().isOk().expectBody();
    }

    private void inTx(Runnable r) {
        tx.executeWithoutResult(s -> r.run());
    }

    private void expect(RestTestClient.ResponseSpec spec, int status, String code) {
        spec.expectStatus().isEqualTo(status).expectBody().jsonPath("$.code").isEqualTo(code);
    }

    // ---- receipts

    @Test
    void receiptAddsOnHandAndSetsAverage() {
        Map<?, ?> mv = postReceipt(manager, receipt(20000, "DN 55120", "DELIVERED", 58.00, null))
                .expectStatus().isCreated().expectBody(Map.class).returnResult().getResponseBody();
        assertThat(mv.get("type")).isEqualTo("RECEIPT");
        assertThat(((Number) mv.get("landedCost")).doubleValue()).isEqualTo(58.0);
        assertThat(((Number) mv.get("avgCostAfter")).doubleValue()).isEqualTo(58.0);
        assertThat(mv.get("createdByName")).isEqualTo("Boss Person");

        stockAs(manager).jsonPath("$.onHand").isEqualTo(20000).jsonPath("$.committed").isEqualTo(0)
                .jsonPath("$.available").isEqualTo(20000).jsonPath("$.oversold").isEqualTo(0)
                .jsonPath("$.recountNeeded").isEqualTo(false).jsonPath("$.avgCost").isEqualTo(58.0)
                .jsonPath("$.stockValue").isEqualTo(1160000.0);
        manager.get().uri("/api/v1/stock/movements").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.content[0].type").isEqualTo("RECEIPT")
                .jsonPath("$.content[0].landedCost").isEqualTo(58.0)
                .jsonPath("$.content[0].avgCostAfter").isEqualTo(58.0)
                .jsonPath("$.content[0].createdByName").isEqualTo("Boss Person");
    }

    @Test
    void pickedUpAddsPickupCost() {
        adjustDelta(18000);
        costReset(57);
        Map<?, ?> mv = postReceipt(manager, receipt(10000, "PU 7", "PICKED_UP", 58.50, 1.50))
                .expectStatus().isCreated().expectBody(Map.class).returnResult().getResponseBody();
        assertThat(((Number) mv.get("landedCost")).doubleValue()).isEqualTo(60.0);
        stockAs(manager).jsonPath("$.onHand").isEqualTo(28000).jsonPath("$.avgCost").isEqualTo(58.0714);
    }

    @Test
    void receiptModeRules() {
        expect(postReceipt(manager, receipt(100, "R", "PICKED_UP", 58, null)), 400, "INVALID_RECEIPT");
        expect(postReceipt(manager, receipt(100, "R", "DELIVERED", 58, 1.5)), 400, "INVALID_RECEIPT");
        expect(postReceipt(manager, receipt(100, "R", "DELIVERED", 58.12345, null)), 400, "VALIDATION_FAILED");
        postReceipt(manager, receipt(100, "R", "DELIVERED", null, null)).expectStatus().isBadRequest();
    }

    @Test
    void receiptAfterNegativeStockResetsAverage() {
        receive(100, 57);
        inTx(() -> {
            stock.commit(1, 400);
            stock.deliver(1, 400);
        });
        stockAs(manager).jsonPath("$.onHand").isEqualTo(-300);
        receive(1000, 60);
        stockAs(manager).jsonPath("$.onHand").isEqualTo(700).jsonPath("$.avgCost").isEqualTo(60.0);
    }

    @Test
    void receiptWithUncostedStockUsesLandedCost() {
        adjustDelta(5000);
        stockAs(manager).jsonPath("$.avgCost").isEmpty().jsonPath("$.stockValue").isEmpty();
        receive(1000, 60);
        stockAs(manager).jsonPath("$.avgCost").isEqualTo(60.0);
    }

    @Test
    void deliveryAndAdjustmentKeepAverage() {
        receive(10000, 57);
        inTx(() -> {
            stock.commit(1, 2000);
            stock.deliver(1, 2000);
        });
        adjustDelta(-150);
        stockAs(manager).jsonPath("$.onHand").isEqualTo(7850).jsonPath("$.avgCost").isEqualTo(57.0)
                .jsonPath("$.stockValue").isEqualTo(447450.0);
    }

    @Test
    void costResetByManagerOnly() {
        Map<?, ?> mv = manager.post().uri("/api/v1/stock/cost-reset").header("Content-Type", "application/json")
                .body(Map.of("avgCost", 57.5, "reason", "Go-live")).exchange()
                .expectStatus().isOk().expectBody(Map.class).returnResult().getResponseBody();
        assertThat(mv.get("type")).isEqualTo("COST_RESET");
        assertThat(mv.get("onHandDelta")).isEqualTo(0);
        assertThat(mv.get("committedDelta")).isEqualTo(0);
        assertThat(((Number) mv.get("avgCostAfter")).doubleValue()).isEqualTo(57.5);
        inventory.post().uri("/api/v1/stock/cost-reset").header("Content-Type", "application/json")
                .body(Map.of("avgCost", 57.5, "reason", "x")).exchange().expectStatus().isForbidden();
        manager.post().uri("/api/v1/stock/cost-reset").header("Content-Type", "application/json")
                .body(Map.of("avgCost", 57.5)).exchange().expectStatus().isBadRequest();
    }

    @Test
    void salesSeesNoCostFields() {
        receive(1000, 58);
        sales.get().uri("/api/v1/stock").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.onHand").isEqualTo(1000).jsonPath("$.avgCost").isEmpty()
                .jsonPath("$.stockValue").isEmpty();
        sales.get().uri("/api/v1/stock/movements").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.content[0].purchasePrice").isEmpty().jsonPath("$.content[0].landedCost").isEmpty()
                .jsonPath("$.content[0].avgCostAfter").isEmpty();
        inventory.get().uri("/api/v1/stock").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.avgCost").isEmpty().jsonPath("$.stockValue").isEmpty();
        inventory.get().uri("/api/v1/stock/movements").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.content[0].purchasePrice").isEqualTo(58.0)
                .jsonPath("$.content[0].landedCost").isEqualTo(58.0)
                .jsonPath("$.content[0].avgCostAfter").isEmpty();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> movementOfType(RestTestClient c, String type) {
        Map<?, ?> page = c.get().uri("/api/v1/stock/movements").exchange().expectStatus().isOk()
                .expectBody(Map.class).returnResult().getResponseBody();
        return ((java.util.List<Map<String, Object>>) page.get("content")).stream()
                .filter(m -> type.equals(m.get("type"))).findFirst().orElseThrow();
    }

    @Test
    void freeTextThatCouldHoldCostIsBlankedByRole() {
        Map<String, Object> r = receipt(500, "DN 9", "DELIVERED", 58, null);
        r.put("notes", "price up 1.20 on supplier invoice");
        postReceipt(manager, r).expectStatus().isCreated();
        manager.post().uri("/api/v1/stock/cost-reset").header("Content-Type", "application/json")
                .body(Map.of("avgCost", 57.5, "reason", "receipt was 58.50 not 85.50")).exchange().expectStatus().isOk();

        assertThat(movementOfType(manager, "COST_RESET").get("reason")).isEqualTo("receipt was 58.50 not 85.50");
        assertThat(movementOfType(manager, "RECEIPT").get("notes")).isEqualTo("price up 1.20 on supplier invoice");
        assertThat(movementOfType(inventory, "COST_RESET").get("reason")).isNull();
        assertThat(movementOfType(inventory, "RECEIPT").get("notes")).isEqualTo("price up 1.20 on supplier invoice");
        assertThat(movementOfType(sales, "COST_RESET").get("reason")).isNull();
        assertThat(movementOfType(sales, "RECEIPT").get("notes")).isNull();
    }

    @Test
    void receiptNeedsReference() {
        postReceipt(manager, receipt(100, null, "DELIVERED", 58, null)).expectStatus().isBadRequest();
    }

    @Test
    void salesCannotReceive() {
        postReceipt(sales, receipt(100, "R", "DELIVERED", 58, null)).expectStatus().isForbidden();
        postAdjust(sales, Map.of("deltaLitres", 5, "reason", "x")).expectStatus().isForbidden();
    }

    @Test
    void inventoryCanReceiveAndAdjust() {
        postReceipt(inventory, receipt(100, "R", "DELIVERED", 58, null)).expectStatus().isCreated();
        postAdjust(inventory, Map.of("deltaLitres", -5, "reason", "x")).expectStatus().isCreated();
    }

    // ---- adjustments

    @Test
    void adjustByCountedValue() {
        receive(20000, 58);
        Map<?, ?> mv = postAdjust(manager, Map.of("countedOnHand", 19850, "reason", "Dip test"))
                .expectStatus().isCreated().expectBody(Map.class).returnResult().getResponseBody();
        assertThat(mv.get("onHandDelta")).isEqualTo(-150);
        assertThat(mv.get("reason")).isEqualTo("Dip test");
        assertThat(mv.get("onHandAfter")).isEqualTo(19850);
    }

    @Test
    void adjustNeedsExactlyOneOfDeltaOrCount() {
        receive(1000, 58);
        expect(postAdjust(manager, Map.of("reason", "x")), 400, "INVALID_ADJUSTMENT");
        expect(postAdjust(manager, Map.of("deltaLitres", 5, "countedOnHand", 10, "reason", "x")), 400,
                "INVALID_ADJUSTMENT");
        expect(postAdjust(manager, Map.of("deltaLitres", 0, "reason", "x")), 400, "INVALID_ADJUSTMENT");
        expect(postAdjust(manager, Map.of("countedOnHand", 1000, "reason", "x")), 400, "INVALID_ADJUSTMENT");
        expect(postAdjust(manager, Map.of("countedOnHand", -1, "reason", "x")), 400, "INVALID_ADJUSTMENT");
    }

    @Test
    void adjustWithoutReason() {
        postAdjust(manager, Map.of("deltaLitres", 5)).expectStatus().isBadRequest();
        postAdjust(manager, Map.of("deltaLitres", 5, "reason", " ")).expectStatus().isBadRequest();
    }

    @Test
    void adjustBelowZero() {
        receive(100, 58);
        expect(postAdjust(manager, Map.of("deltaLitres", -101, "reason", "x")), 409, "NEGATIVE_STOCK");
    }

    // ---- bounds

    @Test
    void litresAreCapped() {
        expect(postReceipt(manager, receipt(10_000_001, "R", "DELIVERED", 58, null)), 400, "VALIDATION_FAILED");
        expect(postAdjust(manager, Map.of("deltaLitres", 10_000_001, "reason", "x")), 400, "VALIDATION_FAILED");
        expect(postAdjust(manager, Map.of("deltaLitres", -10_000_001, "reason", "x")), 400, "VALIDATION_FAILED");
        expect(postAdjust(manager, Map.of("countedOnHand", 10_000_001, "reason", "x")), 400, "VALIDATION_FAILED");
        postReceipt(manager, receipt(10_000_000, "R", "DELIVERED", 58, null)).expectStatus().isCreated();
    }

    @Test
    void oversizedLandedCostIsRejectedAndNothingWritten() {
        expect(postReceipt(manager, receipt(100, "R", "PICKED_UP", 99999999.0000, 1.0000)), 400, "INVALID_RECEIPT");
        stockAs(manager).jsonPath("$.onHand").isEqualTo(0).jsonPath("$.avgCost").isEmpty();
        assertThat(jdbc.queryForObject("SELECT count(*) FROM stock_movement", Integer.class)).isZero();
    }

    @Test
    void nonPositiveStockOperationsAreRejected() {
        receive(1000, 58);
        inTx(() -> stock.commit(1, 100));
        assertThatThrownBy(() -> inTx(() -> stock.commit(1, 0))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> inTx(() -> stock.deliver(1, -5))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> inTx(() -> stock.release(1, 0))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> inTx(() -> stock.reverseDelivery(1, -1))).isInstanceOf(IllegalArgumentException.class);
        StockResponse s = stock.current();
        assertThat(s.onHand()).isEqualTo(1000);
        assertThat(s.committed()).isEqualTo(100);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM stock_movement", Integer.class)).isEqualTo(2);
    }

    // ---- service level

    @Test
    void commitMayExceedOnHand() {
        receive(1000, 58);
        inTx(() -> stock.commit(1, 1500));
        StockResponse s = stock.current();
        assertThat(s.committed()).isEqualTo(1500);
        assertThat(s.oversold()).isEqualTo(500);
        assertThat(s.available()).isEqualTo(-500);
        assertThat(s.recountNeeded()).isFalse();
    }

    @Test
    void deliverMayGoNegative() {
        receive(100, 58);
        inTx(() -> stock.commit(1, 100));
        adjustDelta(-60);
        inTx(() -> stock.deliver(1, 100));
        StockResponse s = stock.current();
        assertThat(s.onHand()).isEqualTo(-60);
        assertThat(s.committed()).isZero();
        assertThat(s.recountNeeded()).isTrue();
    }

    @Test
    void releaseAndReverse() {
        receive(1000, 58);
        inTx(() -> stock.commit(1, 300));
        inTx(() -> stock.release(1, 100));
        assertThat(stock.current().committed()).isEqualTo(200);
        inTx(() -> stock.deliver(1, 200));
        assertThat(stock.current().onHand()).isEqualTo(800);
        inTx(() -> stock.reverseDelivery(1, 200));
        StockResponse s = stock.current();
        assertThat(s.onHand()).isEqualTo(1000);
        assertThat(s.committed()).isEqualTo(200);
    }

    @Test
    void verifyMatchesAfterMixedMovements() {
        receive(1000, 58);
        inTx(() -> {
            stock.commit(1, 300);
            stock.deliver(1, 200);
        });
        adjustDelta(-10);
        costReset(59);
        VerifyResponse v = stock.verify();
        assertThat(v.matches()).isTrue();
        assertThat(v.onHand()).isEqualTo(790);
        assertThat(v.logOnHand()).isEqualTo(790);
        assertThat(v.committed()).isEqualTo(100);
        manager.get().uri("/api/v1/stock/verify").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.matches").isEqualTo(true);
        inventory.get().uri("/api/v1/stock/verify").exchange().expectStatus().isForbidden();

        jdbc.update("UPDATE stock_level SET on_hand = on_hand + 1");
        assertThat(stock.verify().matches()).isFalse();
    }

    @Test
    void movementsFilterByTypesAndManilaDate() {
        receive(1000, 58);
        adjustDelta(-10);
        costReset(59);
        manager.get().uri("/api/v1/stock/movements?type=RECEIPT&type=COST_RESET").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(2)
                .jsonPath("$.content[0].type").isEqualTo("COST_RESET")
                .jsonPath("$.content[1].type").isEqualTo("RECEIPT");
        manager.get().uri("/api/v1/stock/movements").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(3);

        // 2026-11-29 16:30 UTC is 2026-11-30 00:30 in Manila
        jdbc.update("UPDATE stock_movement SET created_at = ?::timestamptz WHERE movement_type = 'RECEIPT'",
                "2026-11-29T16:30:00Z");
        manager.get().uri("/api/v1/stock/movements?type=RECEIPT&from=2026-11-30&to=2026-11-30").exchange()
                .expectStatus().isOk().expectBody().jsonPath("$.totalElements").isEqualTo(1);
        manager.get().uri("/api/v1/stock/movements?type=RECEIPT&from=2026-11-29&to=2026-11-29").exchange()
                .expectStatus().isOk().expectBody().jsonPath("$.totalElements").isEqualTo(0);
    }
}
