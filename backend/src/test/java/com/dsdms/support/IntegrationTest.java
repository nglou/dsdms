package com.dsdms.support;

import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.resttestclient.autoconfigure.AutoConfigureRestTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.client.RestTestClient;
import org.testcontainers.postgresql.PostgreSQLContainer;

/**
 * Base class for integration tests: real app on a random port against a shared PostgreSQL container.
 * Data tables are emptied before every test, so each test seeds its own users.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.admin.username=testadmin", "app.admin.password=Start12345"})
@AutoConfigureRestTestClient
public abstract class IntegrationTest {

    @ServiceConnection
    static final PostgreSQLContainer POSTGRES = new PostgreSQLContainer("postgres:18");

    static {
        POSTGRES.start();
    }

    @Autowired
    protected RestTestClient rest;

    @Autowired
    private JdbcTemplate cleanerJdbc;

    @BeforeEach
    void truncateData() {
        cleanerJdbc.execute("TRUNCATE app_user, user_role, audit_log, spring_session, "
                + "spring_session_attributes RESTART IDENTITY CASCADE");
    }
}
