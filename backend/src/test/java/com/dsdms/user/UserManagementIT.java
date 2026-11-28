package com.dsdms.user;

import com.dsdms.support.IntegrationTest;
import com.dsdms.support.LoginHelper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.client.RestTestClient;

import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

class UserManagementIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired PasswordEncoder encoder;
    @Autowired JdbcTemplate jdbc;

    AppUser boss;
    AppUser alice;
    RestTestClient bossClient;

    private AppUser seed(String username, String password, Set<Role> roles) {
        return users.save(new AppUser(username, encoder.encode(password), "Full " + username, roles, false));
    }

    @BeforeEach
    void seedUsers() {
        boss = seed("boss", "Boss-Password-1", Set.of(Role.MANAGEMENT));
        alice = seed("alice", "Alice-Password-1", Set.of(Role.SALES));
        bossClient = LoginHelper.loggedIn(rest, "boss", "Boss-Password-1");
    }

    private int ver(String username) {
        return users.findByUsername(username).orElseThrow().getVersion();
    }

    private long create(String username, List<String> roles) {
        Map<?, ?> body = bossClient.post().uri("/api/v1/users").header("Content-Type", "application/json")
                .body(Map.of("username", username, "fullName", "New Person", "roles", roles,
                        "initialPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isCreated()
                .expectBody(Map.class).returnResult().getResponseBody();
        return ((Number) body.get("id")).longValue();
    }

    private RestTestClient.ResponseSpec update(RestTestClient c, long id, String fullName, List<String> roles,
            boolean active, int version) {
        return c.put().uri("/api/v1/users/" + id).header("Content-Type", "application/json")
                .body(Map.of("fullName", fullName, "roles", roles, "active", active, "version", version))
                .exchange();
    }

    private void post(String username, String fullName, List<String> roles, String pw, int status, String code) {
        bossClient.post().uri("/api/v1/users").header("Content-Type", "application/json")
                .body(Map.of("username", username, "fullName", fullName, "roles", roles, "initialPassword", pw))
                .exchange().expectStatus().isEqualTo(status).expectBody().jsonPath("$.code").isEqualTo(code);
    }

    @Test
    void nonManagerGets403() {
        RestTestClient a = LoginHelper.loggedIn(rest, "alice", "Alice-Password-1");
        a.get().uri("/api/v1/users").exchange().expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isEqualTo("FORBIDDEN");
        a.post().uri("/api/v1/users").header("Content-Type", "application/json")
                .body(Map.of("username", "zed", "fullName", "Z", "roles", List.of("SALES"),
                        "initialPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isForbidden();
        a.put().uri("/api/v1/users/" + boss.getId()).header("Content-Type", "application/json")
                .body(Map.of("fullName", "x", "roles", List.of("SALES"), "active", true, "version", 0))
                .exchange().expectStatus().isForbidden();
        a.post().uri("/api/v1/users/" + boss.getId() + "/reset-password").header("Content-Type", "application/json")
                .body(Map.of("newPassword", "Diesel-Truck-42")).exchange().expectStatus().isForbidden();
        assertThat(encoder.matches("Boss-Password-1",
                users.findByUsername("boss").orElseThrow().getPasswordHash())).isTrue();
    }

    @Test
    void createsUserWithNormalizedNameAndForcedPasswordChange() {
        bossClient.post().uri("/api/v1/users").header("Content-Type", "application/json")
                .body(Map.of("username", " Bob ", "fullName", "Bob Reyes", "roles", List.of("SALES", "DELIVERY"),
                        "initialPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isCreated()
                .expectBody()
                .jsonPath("$.username").isEqualTo("bob")
                .jsonPath("$.mustChangePassword").isEqualTo(true)
                .jsonPath("$.active").isEqualTo(true)
                .jsonPath("$.roles.length()").isEqualTo(2)
                .jsonPath("$.passwordHash").doesNotExist();
        AppUser bob = users.findByUsername("bob").orElseThrow();
        assertThat(bob.isMustChangePassword()).isTrue();
        assertThat(encoder.matches("Diesel-Truck-42", bob.getPasswordHash())).isTrue();
    }

    @Test
    void createValidation() {
        post("zed", "Z", List.of(), "Diesel-Truck-42", 400, "VALIDATION_FAILED");
        post("zed", " ", List.of("SALES"), "Diesel-Truck-42", 400, "VALIDATION_FAILED");
        post("zed", "Z", List.of("SALES"), "short", 400, "WEAK_PASSWORD");
        post("zed", "Z", List.of("SALES"), "zed", 400, "WEAK_PASSWORD");
        post("!!", "Z", List.of("SALES"), "Diesel-Truck-42", 400, "INVALID_USERNAME");
        assertThat(users.findByUsername("zed")).isEmpty();
    }

    @Test
    void nullRoleElementIsA400OnCreateAndUpdate() {
        // Jackson rejects the null element before bean validation sees it; either way it is a client error.
        bossClient.post().uri("/api/v1/users").header("Content-Type", "application/json")
                .body(Map.of("username", "zed", "fullName", "Z", "roles", Arrays.asList("SALES", null),
                        "initialPassword", "Diesel-Truck-42"))
                .exchange().expectStatus().isBadRequest();
        update(bossClient, alice.getId(), "X", Arrays.asList("SALES", null), true, ver("alice"))
                .expectStatus().isBadRequest();
        assertThat(users.findByUsername("zed")).isEmpty();
    }

    @Test
    void duplicateUsernameDifferentCaseIs409() {
        create("bob", List.of("SALES"));
        post("BOB", "Other", List.of("SALES"), "Diesel-Truck-42", 409, "USERNAME_TAKEN");
        post(" Bob ", "Other", List.of("SALES"), "Diesel-Truck-42", 409, "USERNAME_TAKEN");
    }

    @Test
    void cannotDeactivateLastManager() {
        update(bossClient, boss.getId(), "Boss", List.of("MANAGEMENT"), false, ver("boss"))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("LAST_MANAGER");
        assertThat(users.findByUsername("boss").orElseThrow().isActive()).isTrue();
    }

    @Test
    void cannotRemoveManagementRoleFromLastManager() {
        update(bossClient, boss.getId(), "Boss", List.of("SALES"), true, ver("boss"))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("LAST_MANAGER");
        assertThat(users.findByUsername("boss").orElseThrow().getRoles()).containsExactly(Role.MANAGEMENT);
    }

    @Test
    void inactiveManagerDoesNotCountAsAnotherManager() {
        long second = create("second", List.of("MANAGEMENT"));
        update(bossClient, second, "Second", List.of("MANAGEMENT"), false, ver("second")).expectStatus().isOk();
        update(bossClient, boss.getId(), "Boss", List.of("SALES"), true, ver("boss"))
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("LAST_MANAGER");
    }

    @Test
    void canDemoteManagerWhenAnotherRemains() {
        create("second", List.of("MANAGEMENT"));
        int v = ver("boss");
        update(bossClient, boss.getId(), "Boss", List.of("SALES"), true, v)
                .expectStatus().isOk()
                .expectBody().jsonPath("$.roles[0]").isEqualTo("SALES").jsonPath("$.version").isEqualTo(v + 1);
        // boss demoted themselves: their own session carries the old roles and is gone
        bossClient.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void deactivatingUserKillsTheirSession() {
        RestTestClient a = LoginHelper.loggedIn(rest, "alice", "Alice-Password-1");
        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk();
        update(bossClient, alice.getId(), "Full alice", List.of("SALES"), false, ver("alice"))
                .expectStatus().isOk().expectBody().jsonPath("$.active").isEqualTo(false);
        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized();
        assertThat(jdbc.queryForObject("select count(*) from spring_session where principal_name = 'alice'",
                Integer.class)).isZero();
    }

    @Test
    void changingRolesKillsTheirSession() {
        RestTestClient a = LoginHelper.loggedIn(rest, "alice", "Alice-Password-1");
        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk();
        update(bossClient, alice.getId(), "Full alice", List.of("SALES", "PAYMENTS"), true, ver("alice"))
                .expectStatus().isOk();
        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized();
    }

    @Test
    void renamingOnlyKeepsTheirSession() {
        RestTestClient a = LoginHelper.loggedIn(rest, "alice", "Alice-Password-1");
        update(bossClient, alice.getId(), "Alice Renamed", List.of("SALES"), true, ver("alice"))
                .expectStatus().isOk().expectBody().jsonPath("$.fullName").isEqualTo("Alice Renamed");
        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk();
    }

    @Test
    void resetPasswordKillsSessionAndForcesChange() {
        RestTestClient a = LoginHelper.loggedIn(rest, "alice", "Alice-Password-1");
        bossClient.post().uri("/api/v1/users/" + alice.getId() + "/reset-password")
                .header("Content-Type", "application/json").body(Map.of("newPassword", "Kerosene-Van-77"))
                .exchange().expectStatus().isNoContent();
        a.get().uri("/api/v1/auth/me").exchange().expectStatus().isUnauthorized();
        RestTestClient again = LoginHelper.loggedIn(rest, "alice", "Kerosene-Van-77");
        again.get().uri("/api/v1/auth/me").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.mustChangePassword").isEqualTo(true);
    }

    @Test
    void resetPasswordRejectsWeakAndUnknown() {
        bossClient.post().uri("/api/v1/users/" + alice.getId() + "/reset-password")
                .header("Content-Type", "application/json").body(Map.of("newPassword", "short"))
                .exchange().expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("WEAK_PASSWORD");
        bossClient.post().uri("/api/v1/users/99999/reset-password")
                .header("Content-Type", "application/json").body(Map.of("newPassword", "Kerosene-Van-77"))
                .exchange().expectStatus().isNotFound().expectBody().jsonPath("$.code").isEqualTo("USER_NOT_FOUND");
    }

    @Test
    void staleVersionIs409() {
        int v = ver("alice");
        update(bossClient, alice.getId(), "One", List.of("SALES"), true, v).expectStatus().isOk();
        update(bossClient, alice.getId(), "Two", List.of("SALES"), true, v)
                .expectStatus().isEqualTo(409).expectBody().jsonPath("$.code").isEqualTo("STALE_VERSION");
        assertThat(users.findByUsername("alice").orElseThrow().getFullName()).isEqualTo("One");
    }

    @Test
    void updateValidationAndNotFound() {
        update(bossClient, alice.getId(), "X", List.of(), true, 0)
                .expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        update(bossClient, alice.getId(), " ", List.of("SALES"), true, 0)
                .expectStatus().isBadRequest().expectBody().jsonPath("$.code").isEqualTo("VALIDATION_FAILED");
        bossClient.put().uri("/api/v1/users/" + alice.getId()).header("Content-Type", "application/json")
                .body(Map.of("fullName", "X", "roles", List.of("SALES"), "active", true))
                .exchange().expectStatus().isBadRequest();
        update(bossClient, 99999, "X", List.of("SALES"), true, 0)
                .expectStatus().isNotFound().expectBody().jsonPath("$.code").isEqualTo("USER_NOT_FOUND");
    }

    @Test
    void listsPagedFilteredAndSorted() {
        create("zed", List.of("SALES"));
        AppUser inactive = seed("carl", "Carl-Password-1", Set.of(Role.DELIVERY));
        inactive.setActive(false);
        users.save(inactive);

        bossClient.get().uri("/api/v1/users").exchange().expectStatus().isOk()
                .expectBody()
                .jsonPath("$.totalElements").isEqualTo(4)
                .jsonPath("$.number").isEqualTo(0)
                .jsonPath("$.size").isEqualTo(50)
                .jsonPath("$.content.length()").isEqualTo(4)
                .jsonPath("$.content[0].username").isEqualTo("alice")
                .jsonPath("$.content[3].username").isEqualTo("zed")
                .jsonPath("$.content[0].passwordHash").doesNotExist();
        bossClient.get().uri("/api/v1/users?active=false").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].username").isEqualTo("carl");
        bossClient.get().uri("/api/v1/users?q=FULL AL").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].username").isEqualTo("alice");
        bossClient.get().uri("/api/v1/users?q=OS").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(1)
                .jsonPath("$.content[0].username").isEqualTo("boss");
        bossClient.get().uri("/api/v1/users?q=%25").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.totalElements").isEqualTo(0);
        bossClient.get().uri("/api/v1/users?page=1&size=3").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.content.length()").isEqualTo(1).jsonPath("$.number").isEqualTo(1)
                .jsonPath("$.size").isEqualTo(3);
        bossClient.get().uri("/api/v1/users?size=1000").exchange().expectStatus().isOk()
                .expectBody().jsonPath("$.size").isEqualTo(200);
    }

    @Test
    void auditRowsHaveNoPasswordHashes() {
        long id = create("bob", List.of("SALES"));
        update(bossClient, id, "Bob B", List.of("SALES", "DELIVERY"), true, 0).expectStatus().isOk();
        bossClient.post().uri("/api/v1/users/" + id + "/reset-password")
                .header("Content-Type", "application/json").body(Map.of("newPassword", "Kerosene-Van-77"))
                .exchange().expectStatus().isNoContent();

        List<String> actions = jdbc.queryForList(
                "select action from audit_log where entity_type = 'USER' and action <> 'LOGIN' order by id",
                String.class);
        assertThat(actions).containsExactly("CREATE", "UPDATE", "RESET_PASSWORD");
        Map<String, Object> reset = jdbc.queryForMap("select \"before\"->>'username' bu, \"after\"->>'username' au, "
                + "\"after\"::text a from audit_log where action = 'RESET_PASSWORD'");
        assertThat(reset.get("bu")).isEqualTo("bob");
        assertThat(reset.get("au")).isEqualTo("bob");
        assertThat((String) reset.get("a")).contains("Bob B").doesNotContain("$2").doesNotContain("Kerosene");
        assertThat(jdbc.queryForList(
                "select coalesce(\"before\"::text,'') || coalesce(\"after\"::text,'') from audit_log", String.class))
                .noneMatch(s -> s.contains("$2a$") || s.toLowerCase().contains("password"));
        Map<String, Object> create = jdbc.queryForMap(
                "select \"before\"::text b, \"after\"::text a from audit_log where action = 'CREATE'");
        assertThat(create.get("b")).isNull();
        assertThat((String) create.get("a")).contains("bob").contains("[\"SALES\"]");
        Map<String, Object> upd = jdbc.queryForMap(
                "select \"before\"::text b, \"after\"::text a from audit_log where action = 'UPDATE'");
        assertThat((String) upd.get("b")).contains("New Person");
        assertThat((String) upd.get("a")).contains("Bob B").contains("[\"DELIVERY\", \"SALES\"]");
    }
}
