package com.dsdms.support;

import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import com.dsdms.user.Role;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.util.Set;

/**
 * Base class for integration tests: real app on a random port against a shared PostgreSQL container.
 * Data tables are emptied before every test, so each test seeds its own users.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.admin.username=testadmin", "app.admin.password=Start12345"})
@AutoConfigureRestTestClient
@Import(IntegrationTest.ClockTestConfig.class)
public abstract class IntegrationTest {

    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18");

    static {
        POSTGRES.start();
    }

    /** One shared clock bean (ClockConfig backs off), so every IT reuses one Spring context. */
    @TestConfiguration(proxyBeanMethods = false)
    static class ClockTestConfig {
        @Bean
        MutableClock clock() {
            return new MutableClock();
        }
    }

    @Autowired
    protected RestTestClient rest;

    @Autowired
    protected MutableClock clock;

    @Autowired
    private JdbcTemplate cleanerJdbc;

    @Autowired
    private AppUserRepository seedUsers;

    @Autowired
    private PasswordEncoder seedEncoder;

    /**
     * Creates an active user with one role and returns a client logged in as them. The password follows the test
     * convention {@code <Username>-Password-1}, e.g. "Boss-Password-1" for "boss".
     */
    protected RestTestClient seedUser(String username, String fullName, Role role) {
        String password = Character.toUpperCase(username.charAt(0)) + username.substring(1) + "-Password-1";
        seedUsers.save(new AppUser(username, seedEncoder.encode(password), fullName, Set.of(role), false));
        return LoginHelper.loggedIn(rest, username, password);
    }

    @BeforeEach
    void truncateData() {
        clock.reset();
        cleanerJdbc.execute("TRUNCATE app_user, user_role, audit_log, spring_session, "
                + "spring_session_attributes, base_price, customer_address, customer, stock_movement, price_review, sales_order, number_sequence RESTART IDENTITY CASCADE");
        cleanerJdbc.update("UPDATE stock_level SET on_hand = 0, committed = 0, avg_cost = NULL");
        // TRUNCATE ... CASCADE reaches app_setting through its audit-column FKs to app_user, so put the seed row back.
        cleanerJdbc.update("INSERT INTO app_setting (key, value) VALUES ('oversell_tolerance_litres', '0') "
                + "ON CONFLICT (key) DO UPDATE SET value = '0', version = 0");
    }
}
