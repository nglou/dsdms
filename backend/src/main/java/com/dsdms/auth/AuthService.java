package com.dsdms.auth;

import com.dsdms.audit.AuditService;
import com.dsdms.auth.dto.ChangePasswordRequest;
import com.dsdms.auth.dto.LoginRequest;
import com.dsdms.common.ApiException;
import com.dsdms.common.BusinessClock;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import com.dsdms.user.PasswordPolicy;
import com.dsdms.user.UsernameNormalizer;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import com.dsdms.user.UserService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.core.context.SecurityContext;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.util.Set;

@Service
public class AuthService {

    private static final Logger log = LoggerFactory.getLogger(AuthService.class);

    private final AuthenticationManager authenticationManager;
    private final AppUserRepository users;
    private final PasswordEncoder encoder;
    private final PasswordPolicy passwordPolicy;
    private final UsernameNormalizer normalizer;
    private final AuditService audit;
    private final BusinessClock clock;
    private final SecurityContextRepository contextRepository;
    private final CookieCsrfTokenRepository csrfRepository;
    private final UserService userService;

    public AuthService(AuthenticationManager authenticationManager, AppUserRepository users, PasswordEncoder encoder,
            PasswordPolicy passwordPolicy, UsernameNormalizer normalizer, AuditService audit, BusinessClock clock,
            SecurityContextRepository contextRepository, CookieCsrfTokenRepository csrfRepository,
            UserService userService) {
        this.authenticationManager = authenticationManager;
        this.users = users;
        this.encoder = encoder;
        this.passwordPolicy = passwordPolicy;
        this.normalizer = normalizer;
        this.audit = audit;
        this.clock = clock;
        this.contextRepository = contextRepository;
        this.csrfRepository = csrfRepository;
        this.userService = userService;
    }

    @Transactional
    public DsdmsPrincipal login(LoginRequest login, HttpServletRequest request, HttpServletResponse response) {
        Authentication authenticated = authenticate(login, request);
        DsdmsPrincipal principal = (DsdmsPrincipal) authenticated.getPrincipal();

        // Session fixation: never keep a session id the client may have chosen.
        if (request.getSession(false) != null) {
            request.changeSessionId();
        } else {
            request.getSession(true);
        }
        establish(authenticated, request, response);
        // A fresh CSRF token for the new session (the old one may have been planted before login).
        CsrfToken csrf = csrfRepository.generateToken(request);
        csrfRepository.saveToken(csrf, request, response);

        AppUser user = users.findById(principal.userId()).orElseThrow();
        user.setLastLoginAt(clock.now());
        audit.record("USER", user.getId(), "LOGIN", null, null);
        return principal;
    }

    @Transactional
    public void changePassword(DsdmsPrincipal current, ChangePasswordRequest change, HttpServletRequest request,
            HttpServletResponse response) {
        AppUser user = users.findById(current.userId()).orElseThrow();
        // Over-long input cannot be the stored password (bcrypt limit); do not hand it to matches().
        if (tooLongForBcrypt(change.currentPassword())
                || !encoder.matches(change.currentPassword(), user.getPasswordHash())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "BAD_CURRENT_PASSWORD",
                    "The current password is incorrect.");
        }
        String next = change.newPassword();
        if (next.equals(change.currentPassword())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD",
                    "The new password must be different from the current password.");
        }
        passwordPolicy.check(user.getUsername(), next);

        user.setPasswordHash(encoder.encode(next));
        user.setMustChangePassword(false);
        audit.record("USER", user.getId(), "PASSWORD_CHANGE", null, null);

        // Keep the session in step so the must-change-password block lifts without a new login.
        DsdmsPrincipal updated = DsdmsPrincipal.of(user);
        Authentication authentication = UsernamePasswordAuthenticationToken.authenticated(updated, null,
                updated.getAuthorities());
        updated.eraseCredentials();
        establish(authentication, request, response);

        // The usual reason to change a password is "someone may know it": end every other session of this
        // user once this commits, and give the current session a new id. Spring Session saves the renamed
        // session when the response is written, so until then it is stored under the old id; keep both.
        String oldId = request.getSession().getId();
        String newId = request.changeSessionId();
        userService.endSessionsOf(user.getUsername(), Set.of(oldId, newId));
    }

    private Authentication authenticate(LoginRequest login, HttpServletRequest request) {
        String username;
        try {
            username = normalizer.normalize(login.username());
        } catch (ApiException e) {
            // Run the same code path (and cost) as an unknown user; the result is the same generic 401.
            username = "";
        }
        if (tooLongForBcrypt(login.password())) {
            logFailedLogin(username, request);
            throw badCredentials();
        }
        try {
            return authenticationManager.authenticate(
                    UsernamePasswordAuthenticationToken.unauthenticated(username, login.password()));
        } catch (AuthenticationException e) {
            logFailedLogin(username, request);
            throw badCredentials();
        }
    }

    /** The password is never logged. Until lockout is decided (Q-18) this is the only trace of guessing. */
    private static void logFailedLogin(String normalizedUsername, HttpServletRequest request) {
        String name = normalizedUsername.isEmpty() ? "(invalid username)" : normalizedUsername;
        log.warn("Failed login for username '{}' from {}", name, request.getRemoteAddr());
    }

    private void establish(Authentication authentication, HttpServletRequest request, HttpServletResponse response) {
        SecurityContext context = SecurityContextHolder.createEmptyContext();
        context.setAuthentication(authentication);
        // The holder feeds CurrentUserProvider (audit "changed by"); the repository stores it in the session.
        SecurityContextHolder.setContext(context);
        contextRepository.saveContext(context, request, response);
    }

    private static boolean tooLongForBcrypt(String password) {
        return password.getBytes(StandardCharsets.UTF_8).length > PasswordPolicy.MAX_BYTES;
    }

    private static ApiException badCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "Username or password is incorrect.");
    }
}
