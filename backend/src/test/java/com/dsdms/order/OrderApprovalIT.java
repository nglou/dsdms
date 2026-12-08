package com.dsdms.order;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class OrderApprovalIT extends OrderITBase {

    @BeforeEach
    void seed() {
        baseline();
    }

    private Map<?, ?> getOrder(Object id) {
        return json(sales.get().uri("/api/v1/orders/" + id).exchange().expectStatus().isOk());
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    private RestTestClient.ResponseSpec submit(Map<?, ?> o) {
        return post(sales, "/orders/" + o.get("id") + "/submit", Map.of("version", o.get("version")));
    }

    private Map<String, Object> approveBody(Map<?, ?> o, Object expected, Object unitPrice, String reason) {
        Map<String, Object> m = new LinkedHashMap<>();
        if (expected != null) {
            m.put("expectedUnitPrice", expected);
        }
        if (unitPrice != null) {
            m.put("unitPrice", unitPrice);
        }
        if (reason != null) {
            m.put("reason", reason);
        }
        m.put("version", o.get("version"));
        return m;
    }

    private RestTestClient.ResponseSpec approve(RestTestClient c, Map<?, ?> o, Object expected, Object unitPrice,
            String reason) {
        return post(c, "/orders/" + o.get("id") + "/approve", approveBody(o, expected, unitPrice, reason));
    }

    private Map<?, ?> submitted(int litres) {
        return json(submit(newOrder(litres)).expectStatus().isOk());
    }

    @Test
    void submitBeyondStock() {
        Map<?, ?> o = submitted(12_000);
        assertThat(o.get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
        assertThat(o.get("stage")).isEqualTo("AWAITING_APPROVAL");
        assertThat((List<?>) o.get("approvalReasons")).isEqualTo(List.of("OVERSELL"));
        assertThat(o.get("submittedAt")).isNotNull();
        assertThat(o.get("submittedByName")).isEqualTo("Sally Sales");
        assertThat(o.get("unitPrice")).isNull();
        assertThat(committed()).isZero();
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'SUBMIT' "
                + "AND entity_id = ?", o.get("id"))).isEqualTo(1);
    }

    @Test
    void submitWhenNotNeededIs409() {
        Map<?, ?> o = newOrder(100);
        Map<?, ?> p = json(submit(o).expectStatus().isEqualTo(409));
        assertThat(p.get("code")).isEqualTo("APPROVAL_NOT_NEEDED");
        assertThat(p.get("detail")).isEqualTo("This order can be confirmed now.");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("NEW");
    }

    @Test
    void submitWithoutPriceIs409() {
        jdbc.update("DELETE FROM base_price");
        Map<?, ?> o = newOrder(12_000);
        submit(o).expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("NO_BASE_PRICE");
    }

    @Test
    void createWithSubmitIsAllOrNothing() {
        Map<String, Object> b = body(12_000);
        b.put("submit", true);
        Map<?, ?> o = json(post(sales, "/orders", b).expectStatus().isCreated());
        assertThat(o.get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
        assertThat((List<?>) o.get("approvalReasons")).isEqualTo(List.of("OVERSELL"));
        int before = count("SELECT count(*) FROM sales_order");

        Map<String, Object> small = body(100);
        small.put("submit", true);
        post(sales, "/orders", small).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("APPROVAL_NOT_NEEDED");
        assertThat(count("SELECT count(*) FROM sales_order")).isEqualTo(before);
    }

    @Test
    void updateWithSubmitSubmitsInOneTransaction() {
        Map<?, ?> o = newOrder(100);
        Map<String, Object> b = body(12_000);
        b.put("submit", true);
        b.put("version", o.get("version"));
        Map<?, ?> r = json(put(sales, "/orders/" + o.get("id"), b).expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
        assertThat(r.get("quantityLitres")).isEqualTo(12_000);
    }

    @Test
    void updateWithSubmitRollsBackTheEdit() {
        Map<?, ?> o = newOrder(100);
        Map<String, Object> b = body(200);
        b.put("submit", true);
        b.put("version", o.get("version"));
        put(sales, "/orders/" + o.get("id"), b).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("APPROVAL_NOT_NEEDED");
        Map<?, ?> after = getOrder(o.get("id"));
        assertThat(after.get("quantityLitres")).isEqualTo(100);
        assertThat(after.get("orderStatus")).isEqualTo("NEW");
        assertThat(after.get("version")).isEqualTo(o.get("version"));
    }

    @Test
    void confirmAndSubmitTogetherIs400() {
        Map<String, Object> b = body(12_000);
        b.put("submit", true);
        b.put("confirm", true);
        b.put("expectedUnitPrice", 62.0);
        post(sales, "/orders", b).expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
    }

    @Test
    void managerApprovesAtQuote() {
        Map<?, ?> o = submitted(12_000);
        Map<?, ?> r = json(approve(manager, o, 62.0, null, null).expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("CONFIRMED");
        assertThat(dec(r.get("unitPrice"))).isEqualByComparingTo("62.0000");
        assertThat(r.get("priceOverridden")).isEqualTo(false);
        assertThat(r.get("approvedByName")).isEqualTo("Boss Person");
        assertThat(r.get("confirmedByName")).isEqualTo("Boss Person");
        assertThat((List<?>) r.get("approvalReasons")).isEqualTo(List.of("OVERSELL"));
        assertThat(r.get("submittedAt")).isNull();
        assertThat(committed()).isEqualTo(12_000);
        assertThat(json(sales.get().uri("/api/v1/stock").exchange().expectStatus().isOk()).get("oversold"))
                .isEqualTo(2000);
    }

    @Test
    void managerApprovesWithOwnPrice() {
        Map<?, ?> o = submitted(12_000);
        Map<?, ?> r = json(approve(manager, o, null, 63.25, "Short stock; next load dearer").expectStatus().isOk());
        assertThat(dec(r.get("unitPrice"))).isEqualByComparingTo("63.2500");
        assertThat(r.get("priceOverridden")).isEqualTo(true);
        assertThat(r.get("priceOverrideReason")).isEqualTo("Short stock; next load dearer");
        assertThat(dec(r.get("basePrice"))).isEqualByComparingTo("62.5000");
        assertThat(dec(r.get("priceAdjustment"))).isEqualByComparingTo("-0.5000");
        assertThat(dec(r.get("totalAmount"))).isEqualByComparingTo("759000.00");
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'APPROVE' "
                + "AND entity_id = ?", o.get("id"))).isEqualTo(1);
    }

    @Test
    void ownPriceNeedsReason() {
        Map<?, ?> o = submitted(12_000);
        approve(manager, o, null, 63.25, null).expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        approve(manager, o, null, 63.25, "  ").expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        approve(manager, o, null, null, null).expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
    }

    @Test
    void approveAtQuoteChecksPriceChanged() {
        Map<?, ?> o = submitted(12_000);
        setPrice(63);
        approve(manager, o, 62.0, null, null).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("PRICE_CHANGED");
        assertThat(committed()).isZero();
        approve(manager, o, 62.5, null, null).expectStatus().isOk();
    }

    @Test
    void submitAndApproveRefuseInactiveCustomer() {
        Map<?, ?> fresh = newOrder(12_000);
        Map<?, ?> waiting = submitted(12_000);
        jdbc.update("UPDATE customer SET active = false WHERE id = ?", customerId);
        submit(fresh).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("CUSTOMER_INACTIVE");
        approve(manager, waiting, 62.0, null, null).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("CUSTOMER_INACTIVE");
        assertThat(getOrder(waiting.get("id")).get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
        assertThat(committed()).isZero();
    }

    @Test
    void approveRefusesUnitPriceOfZeroOrLessOrTooBig() {
        Map<?, ?> o = submitted(12_000);
        approve(manager, o, null, 0, "Free").expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        approve(manager, o, null, -1, "Negative").expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        approve(manager, o, null, 10000, "Too big").expectStatus().isBadRequest()
                .expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        jdbc.update("UPDATE customer SET price_adjustment = -62.5 WHERE id = ?", customerId);
        Map<?, ?> p = json(approve(manager, o, 0.0, null, null).expectStatus().isBadRequest());
        assertThat(p.get("code")).isEqualTo("VALIDATION_FAILED");
        assertThat(p.get("detail").toString()).contains("must be above zero");
        assertThat(getOrder(o.get("id")).get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
        assertThat(committed()).isZero();
    }

    @Test
    void managerApprovesNewOrderDirectly() {
        Map<?, ?> o = newOrder(500);
        Map<?, ?> r = json(approve(manager, o, null, 64, "Special deal").expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("CONFIRMED");
        assertThat(dec(r.get("unitPrice"))).isEqualByComparingTo("64.0000");
        assertThat(r.get("approvedByName")).isEqualTo("Boss Person");
    }

    @Test
    void approveConfirmedOrderIs409() {
        Map<?, ?> o = confirmedOrder(sales, 100, 62.0);
        approve(manager, o, 62.0, null, null).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void salesCannotApprove() {
        Map<?, ?> o = submitted(12_000);
        approve(sales, o, 62.0, null, null).expectStatus().isForbidden();
        post(sales, "/orders/" + o.get("id") + "/return", Map.of("reason", "no", "version", o.get("version")))
                .expectStatus().isForbidden();
    }

    @Test
    void returnNeedsReasonAndGoesBackToNew() {
        Map<?, ?> o = submitted(12_000);
        post(manager, "/orders/" + o.get("id") + "/return", Map.of("version", o.get("version")))
                .expectStatus().isBadRequest();
        Map<?, ?> r = json(post(manager, "/orders/" + o.get("id") + "/return",
                Map.of("reason", "Split the load", "version", o.get("version"))).expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("NEW");
        assertThat(r.get("approvalReasons")).isNull();
        assertThat(r.get("submittedAt")).isNull();
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'RETURN' "
                + "AND entity_id = ?", o.get("id"))).isEqualTo(1);
    }

    @Test
    void salesWithdraws() {
        Map<?, ?> o = submitted(12_000);
        Map<?, ?> r = json(post(sales, "/orders/" + o.get("id") + "/withdraw", Map.of("version", o.get("version")))
                .expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("NEW");
        assertThat(r.get("approvalReasons")).isNull();
        assertThat(r.get("submittedAt")).isNull();
        assertThat(count("SELECT count(*) FROM audit_log WHERE entity_type = 'SALES_ORDER' AND action = 'WITHDRAW' "
                + "AND entity_id = ?", o.get("id"))).isEqualTo(1);
        Map<?, ?> again = getOrder(o.get("id"));
        post(sales, "/orders/" + o.get("id") + "/withdraw", Map.of("version", again.get("version")))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void editWhileAwaitingIs409() {
        Map<?, ?> o = submitted(12_000);
        Map<String, Object> b = body(13_000);
        b.put("version", o.get("version"));
        put(sales, "/orders/" + o.get("id"), b).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
        confirm(sales, o, 62.0).expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void cancelWhileAwaiting() {
        Map<?, ?> o = submitted(12_000);
        Map<?, ?> r = json(post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "Customer left", "version", o.get("version"))).expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("CANCELLED");
        assertThat(r.get("submittedAt")).isNull();
    }

    @Test
    void listAwaitingApproval() {
        Map<?, ?> a = submitted(12_000);
        newOrder(100);
        Map<?, ?> page = json(sales.get().uri("/api/v1/orders?stage=AWAITING_APPROVAL").exchange().expectStatus().isOk());
        List<?> content = (List<?>) page.get("content");
        assertThat(content).hasSize(1);
        assertThat(((Map<?, ?>) content.get(0)).get("id")).isEqualTo(a.get("id"));
    }

    // ---- during an open price review: 4,000 committed, 11,000 on hand, 6,000 L left at the old price

    private static final int OLD_PRICE_LEFT = 6000;

    private Map<?, ?> submittedDuringReview() {
        stockAt(10000, 4000);
        receive(1000, 59);
        assertThat(reviewRemaining()).isEqualTo(OLD_PRICE_LEFT);
        return submitted(OLD_PRICE_LEFT + 1);
    }

    @Test
    void submitDuringReviewGivesPriceReviewReason() {
        Map<?, ?> o = submittedDuringReview();
        assertThat(o.get("orderStatus")).isEqualTo("AWAITING_APPROVAL");
        assertThat((List<?>) o.get("approvalReasons")).isEqualTo(List.of("PRICE_REVIEW"));
        assertThat(reviewRemaining()).isEqualTo(OLD_PRICE_LEFT);
        assertThat(committed()).isEqualTo(4000);
    }

    @Test
    void managerApprovesDuringReviewTakesWhatIsLeft() {
        Map<?, ?> o = submittedDuringReview();
        Map<?, ?> r = json(approve(manager, o, 62.0, null, null).expectStatus().isOk());
        assertThat(r.get("orderStatus")).isEqualTo("CONFIRMED");
        assertThat(committed()).isEqualTo(4000 + OLD_PRICE_LEFT + 1);
        assertThat(reviewRemaining()).isZero();
        assertThat(count("SELECT old_price_litres_taken FROM sales_order WHERE id = ?", o.get("id")))
                .isEqualTo(OLD_PRICE_LEFT);
    }

    @Test
    void cancelApprovedOrderGivesBackOldPriceLitres() {
        Map<?, ?> o = submittedDuringReview();
        Map<?, ?> approved = json(approve(manager, o, 62.0, null, null).expectStatus().isOk());
        assertThat(reviewRemaining()).isZero();
        post(sales, "/orders/" + o.get("id") + "/cancel",
                Map.of("reason", "Customer left", "version", approved.get("version"))).expectStatus().isOk();
        assertThat(reviewRemaining()).isEqualTo(OLD_PRICE_LEFT);
        assertThat(committed()).isEqualTo(4000);
    }
}
