package com.dsdms.order;

import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.assertj.core.api.Assertions.assertThat;

class OrderConcurrencyIT extends OrderITBase {

    /** Runs every task on its own thread, all released together by one latch; returns the HTTP statuses. */
    private List<Integer> race(List<Callable<Integer>> tasks) throws Exception {
        ExecutorService pool = Executors.newFixedThreadPool(tasks.size());
        CountDownLatch ready = new CountDownLatch(tasks.size());
        CountDownLatch go = new CountDownLatch(1);
        List<Future<Integer>> futures = new ArrayList<>();
        for (Callable<Integer> t : tasks) {
            futures.add(pool.submit(() -> {
                ready.countDown();
                go.await();
                return t.call();
            }));
        }
        ready.await();
        go.countDown();
        List<Integer> statuses = new ArrayList<>();
        for (Future<Integer> f : futures) {
            statuses.add(f.get());
        }
        pool.shutdown();
        return statuses;
    }

    private Callable<Integer> confirmTask(Map<?, ?> order) {
        return () -> sales.post().uri("/api/v1/orders/" + order.get("id") + "/confirm")
                .header("Content-Type", "application/json").body(confirmBody(62.0, order.get("version")))
                .exchange().returnResult(Map.class).getStatus().value();
    }

    private void customerAndPrice() {
        long[] c = newCustomer("-0.5");
        customerId = c[0];
        addressId = c[1];
        setPrice(62.5);
    }

    @Test
    void concurrentConfirmsOfLastLitres() throws Exception {
        customerAndPrice();
        stockAt(1000, 0);
        Map<?, ?> a = newOrder(600);
        Map<?, ?> b = newOrder(600);
        List<Integer> statuses = race(List.of(confirmTask(a), confirmTask(b)));
        assertThat(statuses).containsExactlyInAnyOrder(200, 409);
        assertThat(committed()).isEqualTo(600);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM sales_order WHERE order_status = 'CONFIRMED'",
                Integer.class)).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT count(*) FROM stock_movement WHERE movement_type = 'COMMIT'",
                Integer.class)).isEqualTo(1);
    }

    @Test
    void concurrentConfirmsDuringReviewNeverExceedOldPriceLitres() throws Exception {
        customerAndPrice();
        stockAt(100_000, 99_000);
        receive(50_000, 58);
        assertThat(reviewRemaining()).isEqualTo(1000);
        List<Map<?, ?>> orders = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            orders.add(newOrder(300));
        }
        List<Integer> statuses = race(orders.stream().map(this::confirmTask).toList());
        assertThat(statuses.stream().filter(s -> s == 200).count()).isEqualTo(3);
        assertThat(statuses.stream().filter(s -> s == 409).count()).isEqualTo(2);
        assertThat(reviewRemaining()).isEqualTo(100);
        assertThat(committed()).isEqualTo(99_900);
    }

    @Test
    void concurrentCreatesGetDistinctNumbers() throws Exception {
        customerAndPrice();
        List<Callable<Integer>> tasks = new ArrayList<>();
        for (int i = 0; i < 6; i++) {
            tasks.add(() -> sales.post().uri("/api/v1/orders").header("Content-Type", "application/json")
                    .body(body(100)).exchange().returnResult(Map.class).getStatus().value());
        }
        assertThat(race(tasks)).containsOnly(201);
        assertThat(jdbc.queryForList("SELECT order_no FROM sales_order ORDER BY order_no", String.class))
                .containsExactly("SO-261129-0001", "SO-261129-0002", "SO-261129-0003", "SO-261129-0004",
                        "SO-261129-0005", "SO-261129-0006");
    }
}
