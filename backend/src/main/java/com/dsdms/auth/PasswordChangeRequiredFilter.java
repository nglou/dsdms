package com.dsdms.auth;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.util.Set;

/**
 * Users who must change their password may only reach the auth endpoints needed to do so. Not a Spring bean:
 * it is created and registered in {@link SecurityConfig}, inside the security filter chain only.
 */
class PasswordChangeRequiredFilter extends OncePerRequestFilter {

    private static final Set<String> ALLOWED = Set.of("/api/v1/auth/me", "/api/v1/auth/logout",
            "/api/v1/auth/change-password", "/api/v1/auth/csrf", "/api/v1/auth/login");

    private final JsonMapper mapper;

    PasswordChangeRequiredFilter(JsonMapper mapper) {
        this.mapper = mapper;
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        String path = request.getRequestURI();
        return !path.startsWith("/api/") || ALLOWED.contains(path);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof DsdmsPrincipal p
                && p.mustChangePassword()) {
            ProblemResponses.write(mapper, response, HttpStatus.FORBIDDEN, "PASSWORD_CHANGE_REQUIRED",
                    "You must change your password before continuing.");
            return;
        }
        chain.doFilter(request, response);
    }
}
