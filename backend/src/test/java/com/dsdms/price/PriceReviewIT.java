package com.dsdms.price;

import com.dsdms.support.IntegrationTest;
import com.dsdms.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import com.dsdms.support.Api;

class PriceReviewIT extends IntegrationTest {

    @Autowired JdbcTemplate jdbc;
    @Autowired PriceReviewService reviews;
    @Autowired TransactionTemplate tx;

    RestTestClient manager;
    RestTestClient sales;

    @BeforeEach
    void seed() {
        clock.set(Instant.parse("2026-12-01T02:00:00Z"));
        manager = seedUser("boss", "Boss Person", Role.MANAGEMENT);
        sales = seedUser("sally", "Sally Sales", Role.SALES);
    }

    private void setPrice(Object price) {
        Api.setPrice(manager, price);
    }

    private void stockAt(int onHand, int committed, String avg) {
        jdbc.update("UPDATE stock_level SET on_hand = ?, committed = ?, avg_cost = ?::numeric", onHand, committed, avg);
    }

    private void receive(int litres, Object price, String ref) {
        Api.receive(manager, litres, price, ref);
    }

    private Map<?, ?> review() {
        return manager.get().uri("/api/v1/prices/review").exchange().expectStatus().isOk()
                .expectBody(Map.class).returnResult().getResponseBody();
    }

    private void noReview() {
        manager.get().uri("/api/v1/prices/review").exchange().expectStatus().isNoContent();
    }

    private static BigDecimal num(Map<?, ?> m, String key) {
        return new BigDecimal(m.get(key).toString());
    }

    private int closeAuditCount(String action) {
        return jdbc.queryForObject("SELECT count(*) FROM audit_log WHERE entity_type = 'PRICE_REVIEW' "
                + "AND action = 'CLOSE' AND after->>'closeAction' = ?", Integer.class, action);
    }

    private void classic() {
        setPrice(62.5);
        stockAt(18000, 5000, "57.0000");
    }

    @Test
    void receiptOpensReviewWithOldPriceLitres() {
        classic();
        receive(10000, 60, "DN 77");
        Map<?, ?> r = review();
        assertThat(r.get("oldPriceLitresStart")).isEqualTo(13000);
        assertThat(r.get("oldPriceLitresRemaining")).isEqualTo(13000);
        assertThat(num(r, "avgCostBefore")).isEqualByComparingTo("57.0000");
        assertThat(num(r, "avgCostNow")).isEqualByComparingTo("58.0714");
        assertThat(num(r, "basePriceNow")).isEqualByComparingTo("62.5000");
        assertThat(num(r, "marginNow")).isEqualByComparingTo("4.4286");
        assertThat(r.get("receiptReference")).isEqualTo("DN 77");
        assertThat(r.get("receiptCount")).isEqualTo(1);
        assertThat(r.get("latestReceiptReference")).isEqualTo("DN 77");
        assertThat(r.get("latestReceiptAt")).isEqualTo(r.get("openedAt"));
    }

    @Test
    void uncostedStockIsReported() {
        setPrice(62.5);
        manager.post().uri("/api/v1/stock/adjustments").header("Content-Type", "application/json")
                .body(Map.of("deltaLitres", 5000, "reason", "Opening")).exchange().expectStatus().isCreated();
        receive(1000, 60, "DN 1");
        assertThat(review().get("uncostedLitres")).isEqualTo(5000);
    }

    @Test
    void secondReceiptKeepsOldPriceLitres() {
        classic();
        receive(10000, 60, "DN 1");
        receive(10000, 61, "DN 2");
        Map<?, ?> r = review();
        assertThat(r.get("oldPriceLitresStart")).isEqualTo(13000);
        assertThat(r.get("oldPriceLitresRemaining")).isEqualTo(13000);
        assertThat(r.get("receiptReference")).isEqualTo("DN 1");
        // (18000*57 + 10000*60 + 10000*61) / 38000
        assertThat(num(r, "avgCostNow")).isEqualByComparingTo("58.8421");
    }

    @Test
    void reviewCountsEveryReceiptAndNamesTheLatest() {
        classic();
        receive(10000, 60, "DN 1");
        Map<?, ?> first = review();
        clock.set(Instant.parse("2026-12-01T03:00:00Z"));
        receive(1000, 60, "DN 2");
        receive(1000, 60, "DN 3");
        Map<?, ?> r = review();
        assertThat(r.get("receiptReference")).isEqualTo("DN 1");
        assertThat(r.get("receiptCount")).isEqualTo(3);
        assertThat(r.get("latestReceiptReference")).isEqualTo("DN 3");
        assertThat(Instant.parse((String) r.get("latestReceiptAt")))
                .isAfterOrEqualTo(Instant.parse((String) first.get("openedAt")));
    }

    @Test
    void receiptAfterKeepStartsANewCount() {
        classic();
        receive(10000, 60, "DN 1");
        manager.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isOk();
        receive(1000, 60, "DN 2");
        Map<?, ?> r = review();
        assertThat(r.get("receiptCount")).isEqualTo(1);
        assertThat(r.get("latestReceiptReference")).isEqualTo("DN 2");
    }

    @Test
    void oversoldStockGivesZeroOldPriceLitres() {
        setPrice(62.5);
        stockAt(1000, 3000, "57.0000");
        receive(10000, 60, "DN 1");
        assertThat(review().get("oldPriceLitresStart")).isEqualTo(0);
    }

    @Test
    void settingPriceNowClosesReview() {
        classic();
        receive(10000, 60, "DN 1");
        clock.set(Instant.parse("2026-12-01T02:05:00Z"));
        setPrice(62.5);
        noReview();
        assertThat(closeAuditCount("PRICE_SET")).isEqualTo(1);
    }

    @Test
    void schedulingFutureChangeLeavesReviewOpen() {
        classic();
        receive(10000, 60, "DN 1");
        manager.post().uri("/api/v1/prices").header("Content-Type", "application/json")
                .body(Map.of("basePrice", 64, "effectiveFrom", "2026-12-05T00:00:00Z")).exchange()
                .expectStatus().isCreated();
        review();
        assertThat(closeAuditCount("PRICE_SET")).isZero();
    }

    @Test
    void keepClosesReview() {
        classic();
        receive(10000, 60, "DN 1");
        manager.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isOk();
        noReview();
        assertThat(closeAuditCount("KEPT")).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT close_action FROM price_review", String.class)).isEqualTo("KEPT");
    }

    @Test
    void keepWithoutReviewIs409() {
        setPrice(62.5);
        manager.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("NO_PRICE_REVIEW");
    }

    @Test
    void keepWithoutAnyPriceIs409() {
        stockAt(18000, 5000, "57.0000");
        receive(10000, 60, "DN 1");
        manager.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.code").isEqualTo("NO_BASE_PRICE");
    }

    @Test
    void reviewStaysOpenAcrossMidnight() {
        classic();
        receive(10000, 60, "DN 1");
        clock.set(Instant.parse("2026-12-02T02:00:00Z"));
        review();
    }

    @Test
    void salesCannotSeeReview() {
        sales.get().uri("/api/v1/prices/review").exchange().expectStatus().isForbidden();
        sales.post().uri("/api/v1/prices/review/keep").exchange().expectStatus().isForbidden();
    }

    @Test
    void giveBackIsCappedAtStart() {
        classic();
        receive(10000, 60, "DN 1");
        Long id = jdbc.queryForObject("SELECT id FROM price_review", Long.class);
        int taken = tx.execute(s -> {
            PriceReview open = reviews.lockOpen().orElseThrow();
            return reviews.take(open, 5000, true);
        });
        assertThat(taken).isEqualTo(5000);
        assertThat(remaining()).isEqualTo(8000);
        tx.executeWithoutResult(s -> reviews.giveBack(id, 9000));
        assertThat(remaining()).isEqualTo(13000);
        tx.executeWithoutResult(s -> reviews.giveBack(id + 99, 1));
        assertThat(remaining()).isEqualTo(13000);
    }

    @Test
    void takeCapsWhenNotMustFit() {
        classic();
        receive(10000, 60, "DN 1");
        int taken = tx.execute(s -> reviews.take(reviews.lockOpen().orElseThrow(), 20000, false));
        assertThat(taken).isEqualTo(13000);
        assertThat(remaining()).isZero();
    }

    private int remaining() {
        return jdbc.queryForObject("SELECT old_price_litres_remaining FROM price_review", Integer.class);
    }
}
