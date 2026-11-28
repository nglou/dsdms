package com.dsdms.auth;

import com.dsdms.support.IntegrationTest;
import com.dsdms.support.LoginHelper;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import com.dsdms.user.Role;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.springframework.boot.test.system.CapturedOutput;
import org.springframework.boot.test.system.OutputCaptureExtension;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

@ExtendWith(OutputCaptureExtension.class)
class AuthIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    private AppUser seed(String username, String password, boolean active, boolean mustChange) {
        AppUser u = new AppUser(username, encoder.encode(password), "Alice Cruz", Set.of(Role.SALES), mustChange);
        u.setActive(active);
        return users.save(u);
    }

    private HttpHeaders loginOk(String username, String password) {
        String xsrf = LoginHelper.fetchCsrf(rest);
        return rest.post().uri("/api/v1/auth/login")
                .header("Cookie", "XSRF-TOKEN=" + xsrf).header("X-XSRF-TOKEN", xsrf)
                .header("Content-Type", "application/json")
                .body(Map.of("username", username, "password", password))
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.username").isEqualTo("alice")
                .returnResult().getResponseHeaders();
    }

    @Test
    void loginReturnsMeAndSetsSessionCookie() {
        seed("alice", "Password1!", true, false);
        HttpHeaders headers = loginOk("alice", "Password1!");
        List<String> cookies = headers.get(HttpHeaders.SET_COOKIE);
        String session = cookies.stream().filter(c -> c.startsWith("DSDMS_SESSION=")).findFirst().orElseThrow();
        assertThat(session).contains("HttpOnly").contains("SameSite=Strict");
        assertThat(jdbc.queryForObject("select principal_name from spring_session", String.class)).isEqualTo("alice");
    }

    @Test
    void loginResponseBodyIsMe() {
        seed("alice", "Password1!", true, false);
        String xsrf = LoginHelper.fetchCsrf(rest);
        rest.post().uri("/api/v1/auth/login")
                .header("Cookie", "XSRF-TOKEN=" + xsrf).header("X-XSRF-TOKEN", xsrf)
                .header("Content-Type", "application/json")
                .body(Map.of("username", "alice", "password", "Password1!"))
                .exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.fullName").isEqualTo("Alice Cruz")
                .jsonPath("$.roles[0]").isEqualTo("SALES")
                .jsonPath("$.mustChangePassword").isEqualTo(false)
                .jsonPath("$.passwordHash").doesNotExist();
        assertThat(users.findByUsername("alice").orElseThrow().getLastLoginAt()).isNotNull();
    }

    @Test
    void loginIsCaseAndSpaceInsensitiveOnUsername() {
        seed("alice", "Password1!", true, false);
        loginOk(" ALICE ", "Password1!");
    }

    @Test
    void wrongPasswordUnknownUserAndInactiveUserLookIdentical() {
        seed("alice", "Password1!", true, false);
        seed("bob", "Password1!", false, false);
        String xsrf = LoginHelper.fetchCsrf(rest);
        String[][] attempts = {{"alice", "wrong-password"}, {"nobody", "Password1!"}, {"bob", "Password1!"},
                {"!!", "Password1!"}};
        for (String[] a : attempts) {
            rest.post().uri("/api/v1/auth/login")
                    .header("Cookie", "XSRF-TOKEN=" + xsrf).header("X-XSRF-TOKEN", xsrf)
                    .header("Content-Type", "application/json")
                    .body(Map.of("username", a[0], "password", a[1]))
                    .exchange().expectStatus().isUnauthorized()
                    .expectBody()
                    .jsonPath("$.code").isEqualTo("BAD_CREDENTIALS")
                    .jsonPath("$.detail").isEqualTo("Username or password is incorrect.");
        }
    }

    @Test
    void meWithoutSessionIs401() {
        rest.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized()
                .expectHeader().contentTypeCompatibleWith("application/problem+json")
                .expectBody().jsonPath("$.code").isEqualTo("UNAUTHENTICATED")
                .jsonPath("$.type").doesNotExist();
    }

    @Test
    void meWithSessionReturnsUser() {
        seed("alice", "Password1!", true, false);
        RestTestClient alice = LoginHelper.loggedIn(rest, "alice", "Password1!");
        alice.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.username").isEqualTo("alice");
    }

    @Test
    void logoutEndsSession() {
        seed("alice", "Password1!", true, false);
        LoginHelper.Session s = LoginHelper.login(rest, "alice", "Password1!");
        RestTestClient alice = LoginHelper.clientFor(rest, s);
        alice.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk();
        alice.post().uri("/api/v1/auth/logout").exchange().expectStatus().isNoContent();
        alice.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized();
        assertThat(jdbc.queryForObject("select count(*) from spring_session", Integer.class)).isZero();
    }

    @Test
    void logoutWithoutCsrfIsRejected() {
        seed("alice", "Password1!", true, false);
        LoginHelper.Session s = LoginHelper.login(rest, "alice", "Password1!");
        rest.post().uri("/api/v1/auth/logout").header("Cookie", s.cookieHeader())
                .exchange().expectStatus().isForbidden();
        rest.get().uri("/api/v1/auth/me").header("Cookie", s.cookieHeader())
                .exchange().expectStatus().isOk();
    }

    @Test
    void postWithoutCsrfIsRejected() {
        seed("alice", "Password1!", true, false);
        rest.post().uri("/api/v1/auth/login").header("Content-Type", "application/json")
                .body(Map.of("username", "alice", "password", "Password1!"))
                .exchange().expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isNotEmpty();
    }

    @Test
    void loginRotatesAnExistingSessionId() {
        seed("alice", "Password1!", true, false);
        LoginHelper.Session first = LoginHelper.login(rest, "alice", "Password1!");
        String oldId = new String(Base64.getDecoder().decode(first.sessionId()), StandardCharsets.UTF_8);
        assertThat(jdbc.queryForObject("select count(*) from spring_session where session_id = ?",
                Integer.class, oldId)).isEqualTo(1);

        // Log in again while presenting the real, existing session cookie.
        HttpHeaders h = rest.post().uri("/api/v1/auth/login")
                .header("Cookie", first.cookieHeader()).header("X-XSRF-TOKEN", first.xsrfToken())
                .header("Content-Type", "application/json")
                .body(Map.of("username", "alice", "password", "Password1!"))
                .exchange().expectStatus().isOk().expectBody().returnResult().getResponseHeaders();

        String newCookie = LoginHelper.cookieValue(h, "DSDMS_SESSION");
        assertThat(newCookie).isNotEqualTo(first.sessionId());
        assertThat(jdbc.queryForObject("select count(*) from spring_session where session_id = ?",
                Integer.class, oldId)).isZero();
        assertThat(jdbc.queryForObject("select count(*) from spring_session", Integer.class)).isEqualTo(1);
    }

    @Test
    void sessionTimeoutAndCookieFlagsAreConfigured() {
        seed("alice", "Password1!", true, false);
        HttpHeaders h = loginOk("alice", "Password1!");
        assertThat(jdbc.queryForObject("select max_inactive_interval from spring_session", Integer.class))
                .isEqualTo(7200);
        List<String> cookies = h.get(HttpHeaders.SET_COOKIE);
        assertThat(cookies.stream().filter(c -> c.startsWith("DSDMS_SESSION=")).findFirst().orElseThrow())
                .contains("Secure");
        assertThat(cookies.stream().filter(c -> c.startsWith("XSRF-TOKEN=")).findFirst().orElseThrow())
                .doesNotContain("HttpOnly");
    }

    @Test
    void overLongPasswordsOnChangePasswordAreClientErrors() {
        seed("alice", "Password1!", true, false);
        RestTestClient alice = LoginHelper.loggedIn(rest, "alice", "Password1!");
        change(alice, "Password1!", "x".repeat(100), 400, "WEAK_PASSWORD");
        change(alice, "y".repeat(100), "Diesel-Truck-42", 400, "BAD_CURRENT_PASSWORD");
    }


    @Test
    void mustChangePasswordBlocksOtherApis() {
        seed("alice", "Password1!", true, true);
        RestTestClient alice = LoginHelper.loggedIn(rest, "alice", "Password1!");
        alice.get().uri("/api/v1/users").exchange().expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isEqualTo("PASSWORD_CHANGE_REQUIRED");
        alice.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.mustChangePassword").isEqualTo(true);

        HttpHeaders headers = alice.post().uri("/api/v1/auth/change-password")
                .header("Content-Type", "application/json")
                .body(Map.of("currentPassword", "Password1!", "newPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isNoContent()
                .expectBody().returnResult().getResponseHeaders();
        // The session id rotates on a password change: carry on with the new one.
        alice = LoginHelper.clientFor(rest, new LoginHelper.Session(
                LoginHelper.cookieValue(headers, LoginHelper.SESSION_COOKIE), LoginHelper.fetchCsrf(rest)));

        alice.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.mustChangePassword").isEqualTo(false);
        // no longer blocked by the filter: now the role check answers (alice is SALES)
        alice.get().uri("/api/v1/users").exchange().expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isEqualTo("FORBIDDEN");
        LoginHelper.login(rest, "alice", "Diesel-Truck-42");
    }

    @Test
    void mustChangeSessionCanSignInAsSomeoneElse() {
        seed("alice", "Password1!", true, true);
        AppUser bob = new AppUser("bob", encoder.encode("Password2!"), "Bob Reyes", Set.of(Role.SALES), false);
        users.save(bob);
        LoginHelper.Session s = LoginHelper.login(rest, "alice", "Password1!");
        RestTestClient aliceBrowser = LoginHelper.clientFor(rest, s);
        aliceBrowser.get().uri("/api/v1/users").exchange().expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isEqualTo("PASSWORD_CHANGE_REQUIRED");

        // Same browser (alice's cookies), now logging in as bob: must not be blocked.
        HttpHeaders headers = aliceBrowser.post().uri("/api/v1/auth/login").header("Content-Type", "application/json")
                .body(Map.of("username", "bob", "password", "Password2!"))
                .exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.username").isEqualTo("bob")
                .returnResult().getResponseHeaders();
        RestTestClient bobBrowser = LoginHelper.clientFor(rest, new LoginHelper.Session(
                LoginHelper.cookieValue(headers, LoginHelper.SESSION_COOKIE),
                LoginHelper.cookieValueOrNull(headers, LoginHelper.XSRF_COOKIE) != null
                        ? LoginHelper.cookieValueOrNull(headers, LoginHelper.XSRF_COOKIE) : s.xsrfToken()));
        bobBrowser.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.username").isEqualTo("bob");
    }

    @Test
    void changingPasswordEndsOtherSessionsAndRotatesTheCurrentOne() {
        seed("alice", "Password1!", true, false);
        LoginHelper.Session a = LoginHelper.login(rest, "alice", "Password1!");
        LoginHelper.Session b = LoginHelper.login(rest, "alice", "Password1!");
        RestTestClient clientA = LoginHelper.clientFor(rest, a);
        RestTestClient clientB = LoginHelper.clientFor(rest, b);
        clientB.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk();

        HttpHeaders headers = clientA.post().uri("/api/v1/auth/change-password")
                .header("Content-Type", "application/json")
                .body(Map.of("currentPassword", "Password1!", "newPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isNoContent()
                .expectBody().returnResult().getResponseHeaders();
        String rotated = LoginHelper.cookieValue(headers, LoginHelper.SESSION_COOKIE);
        assertThat(rotated).isNotEqualTo(a.sessionId());

        clientB.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized();
        clientA.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized(); // old id is gone
        RestTestClient newA = LoginHelper.clientFor(rest, new LoginHelper.Session(rotated, a.xsrfToken()));
        newA.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.username").isEqualTo("alice");
        assertThat(jdbc.queryForObject("select count(*) from spring_session", Integer.class)).isEqualTo(1);
    }

    @Test
    void failedLoginIsLoggedWithoutThePassword(CapturedOutput output) {
        seed("alice", "Password1!", true, false);
        String xsrf = LoginHelper.fetchCsrf(rest);
        rest.post().uri("/api/v1/auth/login")
                .header("Cookie", "XSRF-TOKEN=" + xsrf).header("X-XSRF-TOKEN", xsrf)
                .header("Content-Type", "application/json")
                .body(Map.of("username", " ALICE ", "password", "Wrong-Secret-9"))
                .exchange().expectStatus().isUnauthorized();
        assertThat(output.getAll()).contains("Failed login for username 'alice' from ")
                .doesNotContain("Wrong-Secret-9");
    }

    @Test
    void loginDoesNotBumpTheUserVersion() {
        seed("alice", "Password1!", true, false);
        int before = users.findByUsername("alice").orElseThrow().getVersion();
        LoginHelper.login(rest, "alice", "Password1!");
        AppUser after = users.findByUsername("alice").orElseThrow();
        assertThat(after.getLastLoginAt()).isNotNull();
        assertThat(after.getVersion()).isEqualTo(before);
    }

    @Test
    void changePasswordRejectsWrongCurrentAndWeakNew() {
        seed("alice", "Password1!", true, false);
        RestTestClient alice = LoginHelper.loggedIn(rest, "alice", "Password1!");
        change(alice, "nope-nope-1", "Diesel-Truck-42", 400, "BAD_CURRENT_PASSWORD");
        change(alice, "Password1!", "abc1234", 400, "WEAK_PASSWORD");
        change(alice, "Password1!", "password1", 400, "WEAK_PASSWORD");
        change(alice, "Password1!", "Password1!", 400, "WEAK_PASSWORD");
        assertThat(encoder.matches("Password1!", users.findByUsername("alice").orElseThrow().getPasswordHash()))
                .isTrue();
    }

    @Test
    void changePasswordRequiresLogin() {
        String xsrf = LoginHelper.fetchCsrf(rest);
        rest.post().uri("/api/v1/auth/change-password")
                .header("Cookie", "XSRF-TOKEN=" + xsrf).header("X-XSRF-TOKEN", xsrf)
                .header("Content-Type", "application/json")
                .body(Map.of("currentPassword", "a", "newPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isUnauthorized();
    }

    private void change(RestTestClient c, String current, String next, int status, String code) {
        c.post().uri("/api/v1/auth/change-password").header("Content-Type", "application/json")
                .body(Map.of("currentPassword", current, "newPassword", next))
                .exchange().expectStatus().isEqualTo(status)
                .expectBody().jsonPath("$.code").isEqualTo(code);
    }

    @Test
    void auditRecordsLoginWithUser() {
        AppUser alice = seed("alice", "Password1!", true, false);
        LoginHelper.login(rest, "alice", "Password1!");
        Map<String, Object> row = jdbc.queryForMap(
                "select changed_by, entity_id, before, after from audit_log where action = 'LOGIN'");
        assertThat(row.get("changed_by")).isEqualTo(alice.getId());
        assertThat(row.get("entity_id")).isEqualTo(alice.getId());
        assertThat(row.get("before")).isNull();
        assertThat(row.get("after")).isNull();
    }

    @Test
    void auditRecordsPasswordChangeWithoutHashes() {
        AppUser alice = seed("alice", "Password1!", true, false);
        RestTestClient c = LoginHelper.loggedIn(rest, "alice", "Password1!");
        c.post().uri("/api/v1/auth/change-password").header("Content-Type", "application/json")
                .body(Map.of("currentPassword", "Password1!", "newPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isNoContent();
        Map<String, Object> row = jdbc.queryForMap(
                "select changed_by, before, after from audit_log where action = 'PASSWORD_CHANGE'");
        assertThat(row.get("changed_by")).isEqualTo(alice.getId());
        assertThat(row.get("before")).isNull();
        assertThat(row.get("after")).isNull();
    }

    @Test
    void healthIsPublic() {
        rest.get().uri("/actuator/health").exchange().expectStatus().isOk();
    }
}
