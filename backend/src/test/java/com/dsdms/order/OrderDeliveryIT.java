package com.dsdms.order;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

class OrderDeliveryIT extends OrderITBase {

    @BeforeEach
    void seed() {
        baseline();
    }

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    private int onHand() {
        return count("SELECT on_hand FROM stock_level");
    }

    private Map<?, ?> deliver(Map<?, ?> o) {
        return json(post(delivery, "/orders/" + o.get("id") + "/deliver", Map.of("version", o.get("version")))
                .expectStatus().isOk());
    }

    @Test
    void deliverDeductsStock() {
        Map<?, ?> o = confirmedOrder(sales, 5000, 62.0);
        Map<?, ?> d = deliver(o);
        assertThat(d.get("deliveryStatus")).isEqualTo("DELIVERED");
        assertThat(d.get("stage")).isEqualTo("DELIVERED");
        assertThat(d.get("deliveredByName")).isEqualTo("Dan Delivery");
        assertThat(d.get("deliveredAt")).isNotNull();
        assertThat(onHand()).isEqualTo(5000);
        assertThat(committed()).isZero();
        Map<String, Object> m = jdbc.queryForMap("SELECT on_hand_delta, committed_delta, avg_cost_after "
                + "FROM stock_movement WHERE movement_type = 'DELIVERY' AND order_id = ?", o.get("id"));
        assertThat(m.get("on_hand_delta")).isEqualTo(-5000);
        assertThat(m.get("committed_delta")).isEqualTo(-5000);
        assertThat((BigDecimal) m.get("avg_cost_after")).isEqualByComparingTo("58");
    }

    @Test
    void deliverMayTakeOnHandNegative() {
        stockAt(3000, 0);
        Map<?, ?> o = confirmedOrder(manager, 5000, 62.0);
        deliver(o);
        assertThat(onHand()).isEqualTo(-2000);
        Map<?, ?> stock = json(manager.get().uri("/api/v1/stock").exchange().expectStatus().isOk());
        assertThat(stock.get("recountNeeded")).isEqualTo(true);
    }

    @Test
    void codDueDateIsDeliveryDate() {
        Map<?, ?> o = confirmedOrder(sales, 1000, 62.0);
        clock.set(Instant.parse("2026-11-29T20:00:00Z")); // 04:00 on the 30th in Manila
        assertThat(deliver(o).get("paymentDueDate")).isEqualTo("2026-11-30");
    }

    @Test
    void postpaidDueDateIsDeliveryPlusDays() {
        Map<String, Object> b = body(1000);
        b.put("paymentTerm", "POSTPAID");
        b.put("postpaidDays", 30);
        Map<?, ?> created = json(post(sales, "/orders", b).expectStatus().isCreated());
        Map<?, ?> o = json(confirm(sales, created, 62.0).expectStatus().isOk());
        assertThat(o.get("paymentDueDate")).isNull();
        clock.set(Instant.parse("2026-11-29T20:00:00Z"));
        assertThat(deliver(o).get("paymentDueDate")).isEqualTo("2026-12-30");
    }

    @Test
    void salesCannotDeliver() {
        Map<?, ?> o = confirmedOrder(sales, 1000, 62.0);
        post(sales, "/orders/" + o.get("id") + "/deliver", Map.of("version", o.get("version")))
                .expectStatus().isForbidden();
    }

    @Test
    void deliverNewOrderIs409() {
        Map<?, ?> o = newOrder(1000);
        assertThat(json(post(delivery, "/orders/" + o.get("id") + "/deliver", Map.of("version", o.get("version")))
                .expectStatus().isEqualTo(409)).get("code")).isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void deliverAwaitingApprovalIs409() {
        Map<?, ?> o = newOrder(12_000);
        Map<?, ?> submitted = json(post(sales, "/orders/" + o.get("id") + "/submit",
                Map.of("version", o.get("version"))).expectStatus().isOk());
        assertThat(json(post(delivery, "/orders/" + o.get("id") + "/deliver",
                Map.of("version", submitted.get("version"))).expectStatus().isEqualTo(409)).get("code"))
                .isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void deliverTwiceIs409() {
        Map<?, ?> d = deliver(confirmedOrder(sales, 1000, 62.0));
        assertThat(json(post(delivery, "/orders/" + d.get("id") + "/deliver", Map.of("version", d.get("version")))
                .expectStatus().isEqualTo(409)).get("code")).isEqualTo("INVALID_ORDER_STATE");
    }

    @Test
    void undoRestoresStockAndClearsDueDate() {
        Map<?, ?> o = confirmedOrder(sales, 5000, 62.0);
        Map<?, ?> d = deliver(o);
        post(sales, "/orders/" + o.get("id") + "/undo-delivery",
                Map.of("reason", "Wrong truck", "version", d.get("version"))).expectStatus().isForbidden();
        post(delivery, "/orders/" + o.get("id") + "/undo-delivery",
                Map.of("reason", "Wrong truck", "version", d.get("version"))).expectStatus().isForbidden();
        post(manager, "/orders/" + o.get("id") + "/undo-delivery", Map.of("version", d.get("version")))
                .expectStatus().isBadRequest();
        Map<?, ?> u = json(post(manager, "/orders/" + o.get("id") + "/undo-delivery",
                Map.of("reason", "Wrong truck", "version", d.get("version"))).expectStatus().isOk());
        assertThat(u.get("deliveryStatus")).isEqualTo("UNSCHEDULED");
        assertThat(u.get("deliveredAt")).isNull();
        assertThat(u.get("deliveredBy")).isNull();
        assertThat(u.get("paymentDueDate")).isNull();
        assertThat(onHand()).isEqualTo(10000);
        assertThat(committed()).isEqualTo(5000);
        assertThat(count("SELECT count(*) FROM stock_movement WHERE movement_type = 'DELIVERY_REVERSAL' "
                + "AND order_id = ?", o.get("id"))).isEqualTo(1);
        assertThat(jdbc.queryForObject("SELECT after->>'reason' FROM audit_log WHERE action = 'UNDO_DELIVERY'",
                String.class)).isEqualTo("Wrong truck");
        // it can be undone only once
        post(manager, "/orders/" + o.get("id") + "/undo-delivery",
                Map.of("reason", "Again", "version", u.get("version"))).expectStatus().isEqualTo(409);
    }

    @Test
    void historyListsEveryStepWithNames() {
        Map<?, ?> o = newOrder(12_000);
        tick();
        Map<?, ?> submitted = json(post(sales, "/orders/" + o.get("id") + "/submit",
                Map.of("version", o.get("version"))).expectStatus().isOk());
        tick();
        Map<?, ?> approved = json(post(manager, "/orders/" + o.get("id") + "/approve",
                Map.of("expectedUnitPrice", 62.0, "version", submitted.get("version"))).expectStatus().isOk());
        tick();
        deliver(approved);
        List<?> history = sales.get().uri("/api/v1/orders/" + o.get("id") + "/history").exchange()
                .expectStatus().isOk().expectBody(List.class).returnResult().getResponseBody();
        assertThat(history).hasSize(4);
        assertThat(history.stream().map(h -> (Object) ((Map<?, ?>) h).get("action")).toList()).containsExactly("CREATE", "SUBMIT",
                "APPROVE", "DELIVER");
        assertThat(history.stream().map(h -> (Object) ((Map<?, ?>) h).get("byName")).toList()).containsExactly("Sally Sales",
                "Sally Sales", "Boss Person", "Dan Delivery");
        Map<?, ?> first = (Map<?, ?>) history.get(0);
        assertThat(first.get("before")).isNull();
        assertThat(((Map<?, ?>) first.get("after")).get("quantityLitres")).isEqualTo(12_000);
        assertThat(((Map<?, ?>) ((Map<?, ?>) history.get(3)).get("after")).get("deliveryStatus"))
                .isEqualTo("DELIVERED");
    }
}
