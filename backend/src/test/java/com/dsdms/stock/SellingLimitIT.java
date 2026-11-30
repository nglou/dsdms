package com.dsdms.stock;

import com.dsdms.price.PriceReviewService;
import com.dsdms.setting.SettingService;
import com.dsdms.setting.dto.ToleranceRequest;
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

import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class SellingLimitIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;
    @Autowired SellingLimitService limits;
    @Autowired StockService stock;
    @Autowired PriceReviewService reviews;
    @Autowired SettingService settings;
    @Autowired TransactionTemplate tx;

    @BeforeEach
    void seed() {
        users.save(new AppUser("sally", encoder.encode("Sally-Password-1"), "Sally Sales", Set.of(Role.SALES), false));
        jdbc.update("UPDATE stock_level SET on_hand = 1000, committed = 0");
    }

    private void tolerance(int litres) {
        int version = jdbc.queryForObject("SELECT version FROM app_setting", Integer.class);
        tx.executeWithoutResult(s -> settings.setOversellTolerance(new ToleranceRequest(litres, version)));
    }

    private void openReview(int remaining) {
        jdbc.update("INSERT INTO stock_movement (movement_type, on_hand_delta, committed_delta, receipt_mode, "
                + "purchase_price, landed_cost, on_hand_after, committed_after) "
                + "VALUES ('RECEIPT', 1, 0, 'DELIVERED', 60, 60, 1001, 0)");
        jdbc.update("INSERT INTO price_review (opened_at, opened_by_movement_id, old_price_litres_start, "
                + "old_price_litres_remaining) SELECT now(), id, 1000, ? FROM stock_movement", remaining);
    }

    private Set<ApprovalReason> check(int litres) {
        return tx.execute(s -> {
            StockLevel l = stock.lockLevel();
            return limits.check(litres, l, reviews.lockOpen());
        });
    }

    private int confirmable() {
        return tx.execute(s -> {
            StockLevel l = stock.lockLevel();
            return limits.confirmableLitres(l, reviews.lockOpen());
        });
    }

    @Test
    void oversellWithoutTolerance() {
        assertThat(check(1000)).isEmpty();
        assertThat(check(1001)).containsExactly(ApprovalReason.OVERSELL);
        assertThat(confirmable()).isEqualTo(1000);
    }

    @Test
    void toleranceAllowsExtra() {
        tolerance(500);
        assertThat(check(1500)).isEmpty();
        assertThat(check(1501)).containsExactly(ApprovalReason.OVERSELL);
        assertThat(confirmable()).isEqualTo(1500);
    }

    @Test
    void committedCountsAgainstLimit() {
        jdbc.update("UPDATE stock_level SET committed = 400");
        assertThat(check(600)).isEmpty();
        assertThat(check(601)).containsExactly(ApprovalReason.OVERSELL);
        assertThat(confirmable()).isEqualTo(600);
    }

    @Test
    void confirmableNeverNegative() {
        jdbc.update("UPDATE stock_level SET committed = 3000");
        assertThat(confirmable()).isZero();
    }

    @Test
    void reviewLimitsIndependentlyOfTolerance() {
        tolerance(500);
        openReview(300);
        assertThat(check(300)).isEmpty();
        assertThat(check(301)).containsExactly(ApprovalReason.PRICE_REVIEW);
        assertThat(confirmable()).isEqualTo(300);
    }

    @Test
    void bothReasons() {
        openReview(300);
        assertThat(check(1001)).containsExactlyInAnyOrder(ApprovalReason.OVERSELL, ApprovalReason.PRICE_REVIEW);
    }

    @Test
    void stockEndpointShowsConfirmable() {
        RestTestClient sales = LoginHelper.loggedIn(rest, "sally", "Sally-Password-1");
        sales.get().uri("/api/v1/stock").exchange().expectStatus().isOk().expectBody()
                .jsonPath("$.confirmableLitres").isEqualTo(1000).jsonPath("$.priceReviewOpen").isEqualTo(false);
        openReview(300);
        sales.get().uri("/api/v1/stock").exchange().expectBody()
                .jsonPath("$.confirmableLitres").isEqualTo(300).jsonPath("$.priceReviewOpen").isEqualTo(true);
    }
}
