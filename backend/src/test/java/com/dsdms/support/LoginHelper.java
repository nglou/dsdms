package com.dsdms.support;

import org.springframework.http.HttpHeaders;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.util.List;
import java.util.Map;

/**
 * Logs in through the real API (CSRF token first, then login) and hands back a client that sends the
 * session and XSRF cookies plus the {@code X-XSRF-TOKEN} header on every call. RestTestClient keeps no cookies itself.
 */
public final class LoginHelper {

    public static final String SESSION_COOKIE = "DSDMS_SESSION";
    public static final String XSRF_COOKIE = "XSRF-TOKEN";

    private LoginHelper() {
    }

    public record Session(String sessionId, String xsrfToken) {

        public String cookieHeader() {
            return SESSION_COOKIE + "=" + sessionId + "; " + XSRF_COOKIE + "=" + xsrfToken;
        }
    }

    /** GET /api/v1/auth/csrf and return the XSRF-TOKEN cookie value. */
    public static String fetchCsrf(RestTestClient rest) {
        HttpHeaders headers = rest.get().uri("/api/v1/auth/csrf").exchange()
                .expectStatus().isNoContent()
                .expectBody().returnResult().getResponseHeaders();
        return cookieValue(headers, XSRF_COOKIE);
    }

    public static Session login(RestTestClient rest, String username, String password) {
        String xsrf = fetchCsrf(rest);
        HttpHeaders headers = rest.post().uri("/api/v1/auth/login")
                .header("Cookie", XSRF_COOKIE + "=" + xsrf)
                .header("X-XSRF-TOKEN", xsrf)
                .header("Content-Type", "application/json")
                .body(Map.of("username", username, "password", password))
                .exchange().expectStatus().isOk()
                .expectBody().returnResult().getResponseHeaders();
        String newXsrf = cookieValueOrNull(headers, XSRF_COOKIE);
        return new Session(cookieValue(headers, SESSION_COOKIE), newXsrf != null ? newXsrf : xsrf);
    }

    /** A client that sends this session's cookies and CSRF header on every request. */
    public static RestTestClient clientFor(RestTestClient rest, Session session) {
        return rest.mutate()
                .defaultHeader("Cookie", session.cookieHeader())
                .defaultHeader("X-XSRF-TOKEN", session.xsrfToken())
                .build();
    }

    public static RestTestClient loggedIn(RestTestClient rest, String username, String password) {
        return clientFor(rest, login(rest, username, password));
    }

    public static String cookieValue(HttpHeaders headers, String name) {
        String value = cookieValueOrNull(headers, name);
        if (value == null) {
            throw new AssertionError("No Set-Cookie for " + name + " in " + headers);
        }
        return value;
    }

    public static String cookieValueOrNull(HttpHeaders headers, String name) {
        List<String> setCookies = headers.get(HttpHeaders.SET_COOKIE);
        if (setCookies == null) {
            return null;
        }
        for (String c : setCookies) {
            if (c.startsWith(name + "=")) {
                int end = c.indexOf(';');
                return c.substring(name.length() + 1, end < 0 ? c.length() : end);
            }
        }
        return null;
    }
}
