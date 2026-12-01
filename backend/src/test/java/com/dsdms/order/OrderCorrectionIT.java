package com.dsdms.order;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class OrderCorrectionIT extends OrderITBase {

    @BeforeEach
    void seed() {
        baseline();
    }

    /** The edit request: the same customer, the given quantity, and the order's version. */
    private Map<String, Object> edit(Map<?, ?> o, int litres) {
        Map<String, Object> m = body(litres);
        m.put("version", o.get("version"));
        return m;
    }

    private Map<?, ?> getOrder(Object id) {
        return json(sales.get().uri("/api/v1/orders/" + id).exchange().expectStatus().isOk());
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    @Test
    void raiseQuantityCommitsDifference() {
        Map<?, ?> o = confirmedOrder(sales, 5000, 62.0);
        setPrice(70);
        Map<?, ?> edited = json(put(sales, "/orders/" + o.get("id"), edit(o, 6000)).expectStatus().isOk());
        assertThat(committed()).isEqualTo(6000);
        assertThat(count("SELECT count(*) FROM stock_movement WHERE movement_type = 'COMMIT' AND order_id = ? "
                + "AND committed_delta = 1000", o.get("id"))).isEqualTo(1);
        assertThat(edited.get("quantityLitres")).isEqualTo(6000);
        assertThat(dec(edited.get("unitPrice"))).isEqualByComparingTo("62.0000");
        assertThat(dec(edited.get("totalAmount"))).isEqualByComparingTo("372000.00");
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND entity_id = ? "
                + "AND action = 'UPDATE'", o.get("id"))).isEqualTo(1);
    }

    @Test
    void salesRaiseBeyondToleranceIs409AndChangesNothing() {
        Map<?, ?> o = confirmedOrder(sales, 9500, 62.0);
        Map<?, ?> problem = json(put(sales, "/orders/" + o.get("id"), edit(o, 10500)).expectStatus().isEqualTo(409));
        assertThat(problem.get("code")).isEqualTo("APPROVAL_REQUIRED");
        assertThat(problem.get("detail")).isEqualTo("Ask Management to make this change.");
        assertThat(problem.get("reasons")).isEqualTo(List.of("OVERSELL"));
        assertThat(committed()).isEqualTo(9500);
        assertThat(getOrder(o.get("id")).get("quantityLitres")).isEqualTo(9500);
        assertThat(count("SELECT count(*) FROM stock_movement WHERE movement_type = 'COMMIT'")).isEqualTo(1);
    }

    @Test
    void managerRaiseBeyondStockAllowed() {
        Map<?, ?> o = confirmedOrder(sales, 9500, 62.0);
        put(manager, "/orders/" + o.get("id"), edit(o, 10500)).expectStatus().isOk();
        assertThat(committed()).isEqualTo(10500);
    }

    @Test
    void raiseDuringReviewTakesOldPriceLitres() {
        Map<?, ?> o = confirmedOrder(sales, 3000, 62.0);
        receive(1000, 59);
        assertThat(reviewRemaining()).isEqualTo(7000);
        put(sales, "/orders/" + o.get("id"), edit(o, 4000)).expectStatus().isOk();
        assertThat(reviewRemaining()).isEqualTo(6000);
        assertThat(count("SELECT old_price_litres_taken FROM sales_order")).isEqualTo(1000);
        assertThat(count("SELECT count(*) FROM sales_order WHERE review_id IS NOT NULL")).isEqualTo(1);
    }

    @Test
    void raiseDuringReviewBeyondRemainingNeedsManagement() {
        Map<?, ?> o = confirmedOrder(sales, 3000, 62.0);
        receive(1000, 59);
        Map<?, ?> problem = json(put(sales, "/orders/" + o.get("id"), edit(o, 11000)).expectStatus().isEqualTo(409));
        assertThat(problem.get("code")).isEqualTo("APPROVAL_REQUIRED");
        assertThat(reviewRemaining()).isEqualTo(7000);
    }

    @Test
    void lowerQuantityReleasesAndGivesBack() {
        stockAt(10000, 4000);
        receive(1000, 59);
        Map<?, ?> o = confirmedOrder(sales, 3000, 62.0);
        assertThat(reviewRemaining()).isEqualTo(3000);
        put(sales, "/orders/" + o.get("id"), edit(o, 2000)).expectStatus().isOk();
        assertThat(committed()).isEqualTo(6000);
        assertThat(reviewRemaining()).isEqualTo(4000);
        assertThat(count("SELECT old_price_litres_taken FROM sales_order")).isEqualTo(2000);
        assertThat(count("SELECT count(*) FROM stock_movement WHERE movement_type = 'RELEASE' AND order_id = ? "
                + "AND committed_delta = -1000", o.get("id"))).isEqualTo(1);
    }

    @Test
    void overriddenPriceStaysOnEdit() {
        Map<?, ?> o = newOrder(1000);
        Map<String, Object> approve = new LinkedHashMap<>();
        approve.put("unitPrice", 60);
        approve.put("reason", "Loyal customer");
        approve.put("version", o.get("version"));
        Map<?, ?> approved = json(post(manager, "/orders/" + o.get("id") + "/approve", approve)
                .expectStatus().isOk());
        Map<?, ?> edited = json(put(manager, "/orders/" + o.get("id"), edit(approved, 2000)).expectStatus().isOk());
        assertThat(dec(edited.get("unitPrice"))).isEqualByComparingTo("60.0000");
        assertThat(edited.get("priceOverridden")).isEqualTo(true);
        assertThat(dec(edited.get("totalAmount"))).isEqualByComparingTo("120000.00");
    }

    @Test
    void editDeliveredIs409() {
        Map<?, ?> o = confirmedOrder(sales, 1000, 62.0);
        Map<?, ?> delivered = json(post(manager, "/orders/" + o.get("id") + "/deliver",
                Map.of("version", o.get("version"))).expectStatus().isOk());
        Map<?, ?> problem = json(put(manager, "/orders/" + o.get("id"), edit(delivered, 900))
                .expectStatus().isEqualTo(409));
        assertThat(problem.get("code")).isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void editCancelledIs409() {
        Map<?, ?> o = confirmedOrder(sales, 1000, 62.0);
        Map<?, ?> cancelled = json(post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "No longer needed", "version", o.get("version"))).expectStatus().isOk());
        Map<?, ?> problem = json(put(sales, "/orders/" + o.get("id"), edit(cancelled, 900))
                .expectStatus().isEqualTo(409));
        assertThat(problem.get("code")).isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void prepaidDueDateFollowsRequestedDate() {
        Map<String, Object> b = body(1000);
        b.put("paymentTerm", "PREPAID");
        Map<?, ?> created = json(post(sales, "/orders", b).expectStatus().isCreated());
        Map<?, ?> o = json(confirm(sales, created, 62.0).expectStatus().isOk());
        assertThat(o.get("paymentDueDate")).isEqualTo("2026-12-02");
        Map<String, Object> e = edit(o, 1000);
        e.put("paymentTerm", "PREPAID");
        e.put("requestedDeliveryDate", "2026-12-05");
        Map<?, ?> edited = json(put(sales, "/orders/" + o.get("id"), e).expectStatus().isOk());
        assertThat(edited.get("paymentDueDate")).isEqualTo("2026-12-05");
    }

    @Test
    void confirmedEditRejectsConfirmSubmitAndOtherCustomer() {
        Map<?, ?> o = confirmedOrder(sales, 1000, 62.0);
        Map<String, Object> withConfirm = edit(o, 1000);
        withConfirm.put("confirm", true);
        withConfirm.put("expectedUnitPrice", 62.0);
        assertThat(json(put(sales, "/orders/" + o.get("id"), withConfirm).expectStatus().isBadRequest())
                .get("code")).isEqualTo("VALIDATION_FAILED");
        Map<String, Object> withSubmit = edit(o, 1000);
        withSubmit.put("submit", true);
        assertThat(json(put(sales, "/orders/" + o.get("id"), withSubmit).expectStatus().isBadRequest())
                .get("code")).isEqualTo("VALIDATION_FAILED");
        Map<String, Object> other = edit(o, 1000);
        other.put("customerId", customerId + 1);
        assertThat(json(put(sales, "/orders/" + o.get("id"), other).expectStatus().isBadRequest())
                .get("code")).isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void unchangedQuantityMovesNothingEvenWhenOversold() {
        Map<?, ?> o = confirmedOrder(sales, 9500, 62.0);
        stockAt(5000, 9500); // oversold now: a Sales edit that keeps the quantity must still pass
        Map<String, Object> e = edit(o, 9500);
        e.put("notes", "Gate code 1234");
        Map<?, ?> edited = json(put(sales, "/orders/" + o.get("id"), e).expectStatus().isOk());
        assertThat(edited.get("notes")).isEqualTo("Gate code 1234");
        assertThat(count("SELECT count(*) FROM stock_movement WHERE movement_type = 'COMMIT'")).isEqualTo(1);
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND entity_id = ? "
                + "AND action = 'UPDATE'", o.get("id"))).isEqualTo(1);
    }
}
