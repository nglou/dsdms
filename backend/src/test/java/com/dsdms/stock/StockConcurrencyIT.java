package com.dsdms.stock;

import com.dsdms.stock.dto.ReceiptRequest;
import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.support.TransactionTemplate;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

class StockConcurrencyIT extends IntegrationTest {

    @Autowired StockService stock;
    @Autowired TransactionTemplate tx;
    @Autowired JdbcTemplate jdbc;

    @Test
    void concurrentReceiptsKeepAverageExact() throws Exception {
        int n = 10;
        ExecutorService pool = Executors.newFixedThreadPool(n);
        CountDownLatch start = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();
        for (int i = 0; i < n; i++) {
            BigDecimal price = new BigDecimal(50 + i);
            futures.add(pool.submit(() -> {
                start.await();
                tx.executeWithoutResult(s -> stock.receive(
                        new ReceiptRequest(100, "DN", null, ReceiptMode.DELIVERED, price, null)));
                return null;
            }));
        }
        start.countDown();
        for (Future<?> f : futures) {
            f.get();
        }
        pool.shutdown();

        assertThat(stock.current().onHand()).isEqualTo(1000);
        assertThat(stock.verify().matches()).isTrue();

        List<Map<String, Object>> rows = jdbc.queryForList(
                "SELECT on_hand_delta, landed_cost FROM stock_movement ORDER BY id");
        assertThat(rows).hasSize(n);
        int onHand = 0;
        BigDecimal avg = null;
        for (Map<String, Object> r : rows) {
            int litres = ((Number) r.get("on_hand_delta")).intValue();
            avg = WeightedAverage.next(onHand, avg, litres, (BigDecimal) r.get("landed_cost"));
            onHand += litres;
        }
        assertThat(jdbc.queryForObject("SELECT avg_cost FROM stock_level", BigDecimal.class))
                .isEqualByComparingTo(avg);
    }
}
