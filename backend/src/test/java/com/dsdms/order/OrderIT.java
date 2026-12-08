package com.dsdms.order;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class OrderIT extends OrderITBase {

    @BeforeEach
    void seed() {
        baseline();
    }

    private Map<?, ?> stock() {
        return json(sales.get().uri("/api/v1/stock").exchange().expectStatus().isOk());
    }

    private Map<?, ?> getOrder(Object id) {
        return json(sales.get().uri("/api/v1/orders/" + id).exchange().expectStatus().isOk());
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    private static Map<String, Object> withVersion(Map<String, Object> b, Object version) {
        b.put("version", version);
        return b;
    }

    private List<?> content(String query) {
        return (List<?>) json(sales.get().uri("/api/v1/orders" + query).exchange().expectStatus().isOk()).get("content");
    }

    // ---- create

    @Test
    void createNewOrder() {
        Map<?, ?> o = newOrder(5000);
        assertThat(o.get("orderNo")).isEqualTo("SO-261129-0001");
        assertThat(o.get("stage")).isEqualTo("NEW");
        assertThat(o.get("orderStatus")).isEqualTo("NEW");
        assertThat(o.get("paymentStatus")).isEqualTo("UNPAID");
        assertThat(o.get("unitPrice")).isNull();
        assertThat(o.get("totalAmount")).isNull();
        assertThat(o.get("deliveryStatus")).isNull();
        assertThat(o.get("customerName")).isEqualTo("Acme Haulage");
        assertThat(o.get("deliveryAddressLabel")).isEqualTo("Yard");
        assertThat(o.get("createdByName")).isEqualTo("Sally Sales");
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'CREATE' "
                + "AND entity_id = ?", o.get("id"))).isEqualTo(1);
        assertThat(committed()).isZero();
    }

    @Test
    void addressOfOtherCustomerIs400() {
        long[] other = newCustomer("0");
        Map<String, Object> b = body(100);
        b.put("deliveryAddressId", other[1]);
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("ADDRESS_MISMATCH");
    }

    @Test
    void inactiveCustomerIs409() {
        jdbc.update("UPDATE customer SET active = false WHERE id = ?", customerId);
        post(sales, "/orders", body(100)).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("CUSTOMER_INACTIVE");
    }

    @Test
    void confirmRefusesInactiveCustomer() {
        Map<?, ?> o = newOrder(100);
        jdbc.update("UPDATE customer SET active = false WHERE id = ?", customerId);
        confirm(sales, o, 62.0).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("CUSTOMER_INACTIVE");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("NEW");
        assertThat(committed()).isZero();
    }

    @Test
    void confirmRefusesUnitPriceOfZeroOrLess() {
        Map<?, ?> o = newOrder(100);
        jdbc.update("UPDATE customer SET price_adjustment = -62.5 WHERE id = ?", customerId);
        Map<?, ?> p = json(confirm(sales, o, 0.0).expectStatus().isBadRequest());
        assertThat(p.get("code")).isEqualTo("VALIDATION_FAILED");
        assertThat(p.get("detail").toString()).contains("must be above zero");
        jdbc.update("UPDATE customer SET price_adjustment = -70 WHERE id = ?", customerId);
        confirm(sales, o, -7.5).expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("NEW");
        assertThat(committed()).isZero();
    }

    @Test
    void validationRules() {
        Map<String, Object> b = body(100);
        b.put("quantityLitres", 10_000_001);
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        b.put("quantityLitres", 0);
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        b = body(100);
        b.put("paymentTerm", "POSTPAID");
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("POSTPAID_DAYS_REQUIRED");
        b = body(100);
        b.put("postpaidDays", 30);
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("POSTPAID_DAYS_REQUIRED");
        b = body(100);
        b.put("confirm", true);
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        b.put("expectedUnitPrice", 62.0);
        b.put("submit", true);
        post(sales, "/orders", b).expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        assertThat(count("SELECT count(*) FROM sales_order")).isZero();
    }

    @Test
    void deliveryUserCannotCreate() {
        post(delivery, "/orders", body(100)).expectStatus().isForbidden();
        post(inventory, "/orders", body(100)).expectStatus().isForbidden();
    }

    // ---- confirm

    @Test
    void confirmLocksPriceAndCommitsStock() {
        Map<?, ?> o = confirmedOrder(sales, 5000, 62.0);
        assertThat(dec(o.get("unitPrice"))).isEqualByComparingTo("62.0000");
        assertThat(dec(o.get("totalAmount"))).isEqualByComparingTo("310000.00");
        assertThat(o.get("deliveryStatus")).isEqualTo("UNSCHEDULED");
        assertThat(o.get("orderStatus")).isEqualTo("CONFIRMED");
        assertThat(o.get("stage")).isEqualTo("FOR_DELIVERY");
        assertThat(o.get("confirmedByName")).isEqualTo("Sally Sales");
        assertThat(stock().get("committed")).isEqualTo(5000);
        Map<?, ?> movements = json(sales.get().uri("/api/v1/stock/movements?type=COMMIT").exchange().expectStatus().isOk());
        Map<?, ?> m = (Map<?, ?>) ((List<?>) movements.get("content")).get(0);
        assertThat(m.get("orderId")).isEqualTo(o.get("id"));
        assertThat(m.get("orderNo")).isEqualTo("SO-261129-0001");
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'CONFIRM'"))
                .isEqualTo(1);
    }

    @Test
    void confirmRefusesWhenQuoteChanged() {
        Map<?, ?> o = newOrder(5000);
        setPrice(63);
        Map<?, ?> p = json(confirm(sales, o, 62.0).expectStatus().isEqualTo(409));
        assertThat(p.get("code")).isEqualTo("PRICE_CHANGED");
        assertThat(p.get("detail").toString()).contains("The price is now 62.5000 per litre (was 62.0000)");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("NEW");
        assertThat(committed()).isZero();
        confirm(sales, o, 62.5).expectStatus().isOk();
    }

    @Test
    void laterPriceChangeDoesNotChangeConfirmedOrder() {
        long firstPriceId = jdbc.queryForObject("SELECT id FROM base_price", Long.class);
        Map<?, ?> o = confirmedOrder(sales, 1000, 62.0);
        setPrice(70);
        Map<?, ?> after = getOrder(o.get("id"));
        assertThat(dec(after.get("unitPrice"))).isEqualByComparingTo("62.0000");
        assertThat(num(after.get("basePriceId"))).isEqualTo(firstPriceId);
    }

    @Test
    void confirmWithoutPriceIs409ForEveryone() {
        jdbc.update("DELETE FROM base_price");
        Map<?, ?> o = newOrder(100);
        confirm(sales, o, 62.0).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("NO_BASE_PRICE");
        confirm(manager, o, 62.0).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("NO_BASE_PRICE");
    }

    @Test
    void confirmTwiceIs409() {
        Map<?, ?> o = confirmedOrder(sales, 100, 62.0);
        confirm(sales, o, 62.0).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
        assertThat(committed()).isEqualTo(100);
    }

    @Test
    void confirmWithStaleVersionIs409() {
        Map<?, ?> o = newOrder(100);
        put(sales, "/orders/" + o.get("id"), withVersion(body(200), o.get("version"))).expectStatus().isOk();
        confirm(sales, o, 62.0).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("STALE_VERSION");
        assertThat(committed()).isZero();
    }

    @Test
    void salesBeyondStockNeedsApproval() {
        Map<?, ?> o = newOrder(10_001);
        Map<?, ?> p = json(confirm(sales, o, 62.0).expectStatus().isEqualTo(409));
        assertThat(p.get("code")).isEqualTo("APPROVAL_REQUIRED");
        assertThat((List<?>) p.get("reasons")).isEqualTo(List.of("OVERSELL"));
        assertThat(p.get("detail").toString()).contains("1 L beyond stock");
        assertThat(p.toString().toLowerCase()).doesNotContain("cost").doesNotContain("margin");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("NEW");
        assertThat(committed()).isZero();
    }

    @Test
    void salesWithinToleranceConfirms() {
        tolerance(2000);
        confirmedOrder(sales, 11_500, 62.0);
        assertThat(stock().get("oversold")).isEqualTo(1500);
        Map<?, ?> o = newOrder(600);
        confirm(sales, o, 62.0).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("APPROVAL_REQUIRED");
    }

    @Test
    void managerConfirmsBeyondStock() {
        Map<?, ?> o = newOrder(15_000);
        confirm(manager, o, 62.0).expectStatus().isOk();
        assertThat(stock().get("oversold")).isEqualTo(5000);
    }

    @Test
    void salesDuringPriceReviewLimitedToOldPriceLitres() {
        stockAt(10000, 4000);
        receive(1000, 59);
        Map<?, ?> o = newOrder(6001);
        Map<?, ?> p = json(confirm(sales, o, 62.0).expectStatus().isEqualTo(409));
        assertThat(p.get("code")).isEqualTo("APPROVAL_REQUIRED");
        assertThat((List<?>) p.get("reasons")).isEqualTo(List.of("PRICE_REVIEW"));
        assertThat(p.get("detail").toString()).contains("fuel was received and the new price is not set yet")
                .contains("6,000 L left at the current price");
        confirmedOrder(sales, 6000, 62.0);
        assertThat(reviewRemaining()).isZero();
        Map<?, ?> next = newOrder(1);
        Map<?, ?> p2 = json(confirm(sales, next, 62.0).expectStatus().isEqualTo(409));
        assertThat((List<?>) p2.get("reasons")).isEqualTo(List.of("PRICE_REVIEW"));
    }

    @Test
    void bothReasonsGiveBothSentences() {
        stockAt(10000, 9500);
        receive(100, 59);
        Map<?, ?> o = newOrder(4000);
        Map<?, ?> p = json(confirm(sales, o, 62.0).expectStatus().isEqualTo(409));
        assertThat((List<?>) p.get("reasons")).isEqualTo(List.of("OVERSELL", "PRICE_REVIEW"));
        assertThat(p.get("detail").toString()).contains("3,400 L beyond stock")
                .contains("500 L left at the current price");
    }

    @Test
    void managerConfirmDuringReviewTakesWhatIsLeft() {
        stockAt(10000, 9500);
        receive(1000, 59);
        assertThat(reviewRemaining()).isEqualTo(500);
        Map<?, ?> o = newOrder(2000);
        confirm(manager, o, 62.0).expectStatus().isOk();
        assertThat(count("SELECT old_price_litres_taken FROM sales_order")).isEqualTo(500);
        assertThat(reviewRemaining()).isZero();
    }

    @Test
    void cancelGivesBackOldPriceLitres() {
        stockAt(10000, 4000);
        receive(1000, 59);
        Map<?, ?> o = confirmedOrder(sales, 3000, 62.0);
        assertThat(reviewRemaining()).isEqualTo(3000);
        post(sales, "/orders/" + o.get("id") + "/cancel", Map.of("reason", "Customer changed mind", "version", o.get("version")))
                .expectStatus().isOk();
        assertThat(reviewRemaining()).isEqualTo(6000);

        Map<?, ?> o2 = confirmedOrder(sales, 1000, 62.0);
        assertThat(reviewRemaining()).isEqualTo(5000);
        manager.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isOk();
        post(sales, "/orders/" + o2.get("id") + "/cancel", Map.of("reason", "Again", "version", o2.get("version")))
                .expectStatus().isOk();
        assertThat(reviewRemaining()).isEqualTo(5000);
    }

    @Test
    void createAndConfirmIsAllOrNothing() {
        Map<String, Object> b = body(20_000);
        b.put("confirm", true);
        b.put("expectedUnitPrice", 62.0);
        post(sales, "/orders", b).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("APPROVAL_REQUIRED");
        assertThat(count("SELECT count(*) FROM sales_order")).isZero();
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER'")).isZero();
        assertThat(count("SELECT count(*) FROM number_sequence")).isZero();
        assertThat(committed()).isZero();
        // the number is not burnt
        assertThat(newOrder(100).get("orderNo")).isEqualTo("SO-261129-0001");
    }

    @Test
    void createWithConfirmWorks() {
        Map<String, Object> b = body(2000);
        b.put("confirm", true);
        b.put("expectedUnitPrice", 62.0);
        Map<?, ?> o = json(post(sales, "/orders", b).expectStatus().isCreated());
        assertThat(o.get("orderStatus")).isEqualTo("CONFIRMED");
        assertThat(dec(o.get("unitPrice"))).isEqualByComparingTo("62.0000");
        assertThat(committed()).isEqualTo(2000);
    }

    @Test
    void updateWithConfirmIsAllOrNothing() {
        Map<?, ?> o = newOrder(100);
        Map<String, Object> b = withVersion(body(20_000), o.get("version"));
        b.put("confirm", true);
        b.put("expectedUnitPrice", 62.0);
        put(sales, "/orders/" + o.get("id"), b).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("APPROVAL_REQUIRED");
        Map<?, ?> after = getOrder(o.get("id"));
        assertThat(after.get("quantityLitres")).isEqualTo(100);
        assertThat(after.get("version")).isEqualTo(o.get("version"));
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'UPDATE'"))
                .isZero();
        b.put("quantityLitres", 3000);
        Map<?, ?> done = json(put(sales, "/orders/" + o.get("id"), b).expectStatus().isOk());
        assertThat(done.get("orderStatus")).isEqualTo("CONFIRMED");
        assertThat(done.get("quantityLitres")).isEqualTo(3000);
        assertThat(committed()).isEqualTo(3000);
    }

    @Test
    void totalRoundsHalfUp() {
        setPrice("62.0050");
        jdbc.update("UPDATE customer SET price_adjustment = 0");
        Map<?, ?> o = confirmedOrder(sales, 3, "62.0050");
        assertThat(dec(o.get("totalAmount"))).isEqualByComparingTo("186.02");
    }

    @Test
    void scheduledPriceAndManilaDateAfterMidnight() {
        jdbc.update("UPDATE customer SET price_adjustment = 0");
        clock.set(Instant.parse("2026-11-29T05:00:00Z"));
        manager.post().uri("/api/v1/prices").header("Content-Type", "application/json")
                .body(Map.of("basePrice", 64, "effectiveFrom", "2026-11-30T00:00:00+08:00"))
                .exchange().expectStatus().isCreated();
        clock.set(Instant.parse("2026-11-29T15:59:00Z"));
        Map<?, ?> a = confirmedOrder(sales, 100, 62.5);
        assertThat(dec(a.get("unitPrice"))).isEqualByComparingTo("62.5000");
        assertThat(a.get("orderNo").toString()).startsWith("SO-261129-");
        clock.set(Instant.parse("2026-11-29T16:30:00Z"));
        Map<?, ?> b = confirmedOrder(sales, 100, 64);
        assertThat(dec(b.get("unitPrice"))).isEqualByComparingTo("64.0000");
        assertThat(b.get("orderNo").toString()).startsWith("SO-261130-");
    }

    @Test
    void prepaidGetsDueDateOnConfirm() {
        Map<String, Object> b = body(100);
        b.put("paymentTerm", "PREPAID");
        Map<?, ?> o = json(post(sales, "/orders", b).expectStatus().isCreated());
        assertThat(o.get("paymentDueDate")).isNull();
        Map<?, ?> c = json(confirm(sales, o, 62.0).expectStatus().isOk());
        assertThat(c.get("paymentDueDate")).isEqualTo("2026-12-02");
    }

    // ---- cancel

    @Test
    void cancelConfirmedReleasesStock() {
        Map<?, ?> o = confirmedOrder(sales, 2500, 62.0);
        Map<?, ?> c = json(post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "Truck broke down", "version", o.get("version"))).expectStatus().isOk());
        assertThat(c.get("orderStatus")).isEqualTo("CANCELLED");
        assertThat(c.get("stage")).isEqualTo("CANCELLED");
        assertThat(c.get("cancelReason")).isEqualTo("Truck broke down");
        assertThat(c.get("cancelledByName")).isEqualTo("Sally Sales");
        assertThat(committed()).isZero();
        assertThat(count("SELECT count(*) FROM stock_movement WHERE movement_type = 'RELEASE' AND order_id = ?",
                o.get("id"))).isEqualTo(1);
    }

    @Test
    void cancelNewOrderMovesNoStock() {
        Map<?, ?> o = newOrder(100);
        post(sales, "/orders/" + o.get("id") + "/cancel", Map.of("reason", "Duplicate", "version", o.get("version")))
                .expectStatus().isOk();
        assertThat(count("SELECT count(*) FROM stock_movement WHERE order_id IS NOT NULL")).isZero();
    }

    @Test
    void cancelNeedsReason() {
        Map<?, ?> o = newOrder(100);
        post(sales, "/orders/" + o.get("id") + "/cancel", Map.of("reason", " ", "version", o.get("version")))
                .expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void cancelCancelledIs409() {
        Map<?, ?> o = newOrder(100);
        Map<?, ?> c = json(post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "x", "version", o.get("version"))).expectStatus().isOk());
        post(sales, "/orders/" + o.get("id") + "/cancel", Map.of("reason", "x", "version", c.get("version")))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void cancelDeliveredIs409() {
        Map<?, ?> o = confirmedOrder(sales, 100, 62.0);
        jdbc.update("UPDATE sales_order SET delivery_status = 'DELIVERED', delivered_at = now()");
        post(sales, "/orders/" + o.get("id") + "/cancel", Map.of("reason", "x", "version", o.get("version")))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    // ---- edit

    @Test
    void editNewOrder() {
        Map<?, ?> o = newOrder(100);
        Map<String, Object> b = withVersion(body(250), o.get("version"));
        b.put("notes", "Gate code 1234");
        Map<?, ?> e = json(put(sales, "/orders/" + o.get("id"), b).expectStatus().isOk());
        assertThat(e.get("quantityLitres")).isEqualTo(250);
        assertThat(e.get("notes")).isEqualTo("Gate code 1234");
        assertThat((Integer) e.get("version")).isGreaterThan((Integer) o.get("version"));
        // stale version
        put(sales, "/orders/" + o.get("id"), b).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("STALE_VERSION");
    }

    @Test
    void editCannotChangeCustomerAndNotAfterCancel() {
        Map<?, ?> o = newOrder(100);
        long[] other = newCustomer("0");
        Map<String, Object> b = withVersion(body(100), o.get("version"));
        b.put("customerId", other[0]);
        b.put("deliveryAddressId", other[1]);
        put(sales, "/orders/" + o.get("id"), b).expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        Map<?, ?> c = json(confirm(sales, o, 62.0).expectStatus().isOk());
        Map<?, ?> cancelled = json(post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "Test", "version", c.get("version"))).expectStatus().isOk());
        put(sales, "/orders/" + o.get("id"), withVersion(body(300), cancelled.get("version"))).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    // ---- invoice, roles, list

    @Test
    void paymentsCanSetInvoice() {
        Map<?, ?> o = newOrder(100);
        Map<?, ?> r = json(put(payments, "/orders/" + o.get("id") + "/invoice",
                Map.of("invoiceNo", "INV-0042", "invoiceDate", "2026-11-29", "version", o.get("version")))
                .expectStatus().isOk());
        assertThat(r.get("invoiceNo")).isEqualTo("INV-0042");
        assertThat(r.get("invoiceDate")).isEqualTo("2026-11-29");
        assertThat(count("SELECT count(*) FROM audit_log WHERE action = 'INVOICE'")).isEqualTo(1);
        put(delivery, "/orders/" + o.get("id") + "/invoice",
                Map.of("invoiceNo", "X", "invoiceDate", "2026-11-29", "version", r.get("version")))
                .expectStatus().isForbidden();
    }

    @Test
    void invoiceOnCancelledIs409() {
        Map<?, ?> o = newOrder(100);
        Map<?, ?> c = json(post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "x", "version", o.get("version"))).expectStatus().isOk());
        put(sales, "/orders/" + o.get("id") + "/invoice",
                Map.of("invoiceNo", "X", "invoiceDate", "2026-11-29", "version", c.get("version")))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void everyRoleCanRead() {
        Map<?, ?> o = newOrder(100);
        for (var c : List.of(delivery, inventory, payments, manager)) {
            c.get().uri("/api/v1/orders/" + o.get("id")).exchange().expectStatus().isOk();
            c.get().uri("/api/v1/orders").exchange().expectStatus().isOk();
        }
        sales.get().uri("/api/v1/orders/999999").exchange().expectStatus().isNotFound();
    }

    @Test
    void listFiltersByStage() {
        Map<?, ?> fresh = newOrder(100);
        Map<?, ?> confirmed = confirmedOrder(sales, 200, 62.0);
        Map<?, ?> cancelled = newOrder(300);
        post(sales, "/orders/" + cancelled.get("id") + "/cancel", Map.of("reason", "x", "version", cancelled.get("version")))
                .expectStatus().isOk();

        List<?> forDelivery = content("?stage=FOR_DELIVERY");
        assertThat(forDelivery).hasSize(1);
        Map<?, ?> row = (Map<?, ?>) forDelivery.get(0);
        assertThat(row.get("id")).isEqualTo(confirmed.get("id"));
        assertThat(row.get("customerName")).isEqualTo("Acme Haulage");
        assertThat(row.get("stage")).isEqualTo("FOR_DELIVERY");
        assertThat(new BigDecimal(row.get("balance").toString())).isEqualByComparingTo("12400");

        assertThat(content("?stage=NEW")).hasSize(1);
        assertThat(content("?stage=CANCELLED")).hasSize(1);
        assertThat(content("?stage=DELIVERED")).isEmpty();
        Map<?, ?> all = json(sales.get().uri("/api/v1/orders").exchange().expectStatus().isOk());
        assertThat(all.get("totalElements")).isEqualTo(3);
        List<?> content = (List<?>) all.get("content");
        assertThat(((Map<?, ?>) content.get(0)).get("id")).isEqualTo(cancelled.get("id"));
        assertThat(((Map<?, ?>) content.get(2)).get("id")).isEqualTo(fresh.get("id"));
    }

    @Test
    void listFiltersByCustomerDatesAndSearch() {
        Map<?, ?> a = newOrder(100);
        long[] other = newCustomer("0");
        jdbc.update("UPDATE customer SET name = 'Zeta Freight' WHERE id = ?", other[0]);
        Map<String, Object> b = body(100);
        b.put("customerId", other[0]);
        b.put("deliveryAddressId", other[1]);
        b.put("requestedDeliveryDate", "2026-12-10");
        Map<?, ?> o2 = json(post(sales, "/orders", b).expectStatus().isCreated());

        assertThat(content("?customerId=" + other[0])).hasSize(1);
        assertThat(content("?from=2026-12-05&to=2026-12-31")).hasSize(1);
        assertThat(content("?to=2026-12-02")).hasSize(1);
        assertThat(content("?q=zeta")).hasSize(1);
        List<?> byNo = content("?q=" + a.get("orderNo"));
        assertThat(byNo).hasSize(1);
        assertThat(((Map<?, ?>) byNo.get(0)).get("id")).isEqualTo(a.get("id"));
        assertThat(o2.get("orderNo")).isEqualTo("SO-261129-0002");
    }
}
