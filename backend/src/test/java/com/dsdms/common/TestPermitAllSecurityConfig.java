package com.dsdms.common;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.web.SecurityFilterChain;

/**
 * Test-only: opens the {@code /api/v1/test/**} endpoints (no login, no CSRF) so error handling can be tested
 * without the auth flow. The production chain is untouched and still guards every other path.
 */
@TestConfiguration(proxyBeanMethods = false)
class TestPermitAllSecurityConfig {

    @Bean
    @Order(Ordered.HIGHEST_PRECEDENCE)
    SecurityFilterChain testEndpointsChain(HttpSecurity http) throws Exception {
        http.securityMatcher("/api/v1/test/**")
                .authorizeHttpRequests(auth -> auth.anyRequest().permitAll())
                .csrf(AbstractHttpConfigurer::disable);
        return http.build();
    }
}
