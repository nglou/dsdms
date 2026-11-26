package com.dsdms.auth;

import com.dsdms.common.AppProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.authentication.AccountStatusUserDetailsChecker;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.access.intercept.AuthorizationFilter;
import org.springframework.session.web.http.CookieSerializer;
import org.springframework.session.web.http.DefaultCookieSerializer;
import tools.jackson.databind.json.JsonMapper;

/**
 * Session-based security for a same-origin SPA: cookie session (stored by Spring Session JDBC), CSRF via the
 * XSRF-TOKEN cookie / X-XSRF-TOKEN header, and problem-JSON errors instead of redirects or browser popups.
 */
@Configuration(proxyBeanMethods = false)
@EnableWebSecurity
@EnableMethodSecurity
class SecurityConfig {

    static final String SESSION_COOKIE_NAME = "DSDMS_SESSION";

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, SecurityContextRepository contextRepository,
            CookieCsrfTokenRepository csrfRepository, JsonMapper mapper) throws Exception {
        AuthenticationEntryPoint entryPoint = (request, response, ex) -> ProblemResponses.write(mapper, response,
                HttpStatus.UNAUTHORIZED, "UNAUTHENTICATED", "Authentication is required.");
        AccessDeniedHandler deniedHandler = (request, response, ex) -> {
            if (ex instanceof CsrfException) {
                ProblemResponses.write(mapper, response, HttpStatus.FORBIDDEN, "CSRF_INVALID",
                        "The security token is missing or invalid. Reload the page and try again.");
            } else {
                ProblemResponses.write(mapper, response, HttpStatus.FORBIDDEN, "FORBIDDEN",
                        "You do not have permission to do this.");
            }
        };

        http
                .csrf(csrf -> csrf.spa().csrfTokenRepository(csrfRepository))
                .httpBasic(AbstractHttpConfigurer::disable)
                .formLogin(AbstractHttpConfigurer::disable)
                .requestCache(cache -> cache.disable())
                .securityContext(sc -> sc.securityContextRepository(contextRepository))
                .logout(logout -> logout.logoutUrl("/api/v1/auth/logout")
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
                .exceptionHandling(ex -> ex.authenticationEntryPoint(entryPoint).accessDeniedHandler(deniedHandler))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(HttpMethod.GET, "/actuator/health", "/actuator/health/**",
                                "/actuator/info").permitAll()
                        .requestMatchers(HttpMethod.POST, "/api/v1/auth/login").permitAll()
                        .requestMatchers(HttpMethod.GET, "/api/v1/auth/csrf").permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(new PasswordChangeRequiredFilter(mapper), AuthorizationFilter.class);
        return http.build();
    }

    /** The one place the SecurityContext lives: the HTTP session (which Spring Session keeps in PostgreSQL). */
    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    CookieCsrfTokenRepository csrfTokenRepository(AppProperties props) {
        CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookieCustomizer(cookie -> cookie.sameSite("Strict").secure(props.cookieSecure()));
        return repository;
    }

    @Bean
    CookieSerializer cookieSerializer(AppProperties props) {
        DefaultCookieSerializer serializer = new DefaultCookieSerializer();
        serializer.setCookieName(SESSION_COOKIE_NAME);
        serializer.setUseHttpOnlyCookie(true);
        serializer.setSameSite("Strict");
        serializer.setUseSecureCookie(props.cookieSecure());
        return serializer;
    }

    /**
     * Inactive users are rejected only after the password was checked, so a login attempt costs the same
     * (one bcrypt comparison) whether the user is unknown, inactive or has the wrong password.
     */
    @Bean
    AuthenticationManager authenticationManager(DsdmsUserDetailsService userDetailsService,
            PasswordEncoder passwordEncoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(userDetailsService);
        provider.setPasswordEncoder(passwordEncoder);
        provider.setPreAuthenticationChecks(user -> { });
        provider.setPostAuthenticationChecks(new AccountStatusUserDetailsChecker());
        return new ProviderManager(provider);
    }
}
