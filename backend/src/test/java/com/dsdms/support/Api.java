package com.dsdms.support;

import org.springframework.test.web.servlet.client.RestTestClient;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;

/** Request and JSON helpers shared by the integration tests. {@code uri} is the full path, e.g. "/api/v1/prices". */
public final class Api {

    private Api() {
    }

    public static RestTestClient.ResponseSpec post(RestTestClient c, String uri, Object body) {
        return c.post().uri(uri).header("Content-Type", "application/json").body(body).exchange();
    }

    public static RestTestClient.ResponseSpec put(RestTestClient c, String uri, Object body) {
        return c.put().uri(uri).header("Content-Type", "application/json").body(body).exchange();
    }

    public static void expect(RestTestClient.ResponseSpec spec, int status, String code) {
        spec.expectStatus().isEqualTo(status).expectBody().jsonPath("$.code").isEqualTo(code);
    }

    /** JSON numbers come back as Integer, Long or Double. */
    public static long num(Object o) {
        return ((Number) o).longValue();
    }

    public static long id(Map<?, ?> m) {
        return num(m.get("id"));
    }

    public static int version(Map<?, ?> m) {
        return ((Number) m.get("version")).intValue();
    }

    /** Compares decimals by value: JSON numbers come back as doubles. */
    public static BigDecimal dec(Object o) {
        return new BigDecimal(o.toString());
    }

    /** Sets the base price in force now (as {@code manager}). */
    public static void setPrice(RestTestClient manager, Object price) {
        post(manager, "/api/v1/prices", Map.of("basePrice", price)).expectStatus().isCreated();
    }

    /** Receives delivered fuel at {@code price} per litre (as {@code manager}). */
    public static void receive(RestTestClient manager, int litres, Object price, String reference) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("litres", litres);
        m.put("reference", reference);
        m.put("mode", "DELIVERED");
        m.put("purchasePrice", price);
        post(manager, "/api/v1/stock/receipts", m).expectStatus().isCreated();
    }
}
