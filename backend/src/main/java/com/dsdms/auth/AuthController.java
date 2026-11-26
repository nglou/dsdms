package com.dsdms.auth;

import com.dsdms.auth.dto.ChangePasswordRequest;
import com.dsdms.auth.dto.LoginRequest;
import com.dsdms.auth.dto.MeResponse;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Logout is handled by the security filter chain ({@code POST /api/v1/auth/logout}, 204). */
@RestController
@RequestMapping("/api/v1/auth")
class AuthController {

    private final AuthService auth;

    AuthController(AuthService auth) {
        this.auth = auth;
    }

    /** Forces the deferred CSRF token to load so the XSRF-TOKEN cookie is written. */
    @GetMapping("/csrf")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void csrf(CsrfToken token) {
        token.getToken();
    }

    @PostMapping("/login")
    MeResponse login(@Valid @RequestBody LoginRequest body, HttpServletRequest request,
            HttpServletResponse response) {
        return MeResponse.from(auth.login(body, request, response));
    }

    @GetMapping("/me")
    MeResponse me(@AuthenticationPrincipal DsdmsPrincipal principal) {
        return MeResponse.from(principal);
    }

    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void changePassword(@AuthenticationPrincipal DsdmsPrincipal principal,
            @Valid @RequestBody ChangePasswordRequest body, HttpServletRequest request,
            HttpServletResponse response) {
        auth.changePassword(principal, body, request, response);
    }
}
