package com.dsdms.user;

import com.dsdms.audit.AuditService;
import com.dsdms.common.ApiException;
import com.dsdms.user.dto.CreateUserRequest;
import com.dsdms.user.dto.PageResponse;
import com.dsdms.user.dto.ResetPasswordRequest;
import com.dsdms.user.dto.UpdateUserRequest;
import com.dsdms.user.dto.UserResponse;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.session.FindByIndexNameSessionRepository;
import org.springframework.session.Session;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Locale;
import java.util.Map;
import java.util.Set;

@Service
public class UserService {

    private static final int MAX_PAGE_SIZE = 200;
    private static final Logger log = LoggerFactory.getLogger(UserService.class);

    private final AppUserRepository users;
    private final UsernameNormalizer normalizer;
    private final PasswordPolicy passwordPolicy;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final FindByIndexNameSessionRepository<? extends Session> sessions;

    public UserService(AppUserRepository users, UsernameNormalizer normalizer, PasswordPolicy passwordPolicy,
            PasswordEncoder encoder, AuditService audit,
            FindByIndexNameSessionRepository<? extends Session> sessions) {
        this.users = users;
        this.normalizer = normalizer;
        this.passwordPolicy = passwordPolicy;
        this.encoder = encoder;
        this.audit = audit;
        this.sessions = sessions;
    }

    @Transactional(readOnly = true)
    public PageResponse<UserResponse> list(String q, Boolean active, int page, int size) {
        int safeSize = size < 1 ? 50 : Math.min(size, MAX_PAGE_SIZE);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), safeSize, Sort.by("username").ascending());
        return PageResponse.of(users.search(likePattern(q), active, pageable), UserResponse::of);
    }

    @Transactional
    public UserResponse create(CreateUserRequest request) {
        String username = normalizer.normalize(request.username());
        passwordPolicy.check(username, request.initialPassword());
        if (users.findByUsername(username).isPresent()) {
            throw usernameTaken();
        }
        AppUser user = new AppUser(username, encoder.encode(request.initialPassword()), request.fullName().trim(),
                request.roles(), true);
        try {
            users.saveAndFlush(user);
        } catch (DataIntegrityViolationException e) {
            // Two creates of the same name racing past the check above: the unique constraint decides.
            if (isUsernameConflict(e)) {
                throw usernameTaken();
            }
            throw e;
        }
        audit.record("USER", user.getId(), "CREATE", null, snapshot(user));
        return UserResponse.of(user);
    }

    @Transactional
    public UserResponse update(long id, UpdateUserRequest request) {
        AppUser user = find(id);
        if (user.getVersion() != request.version()) {
            throw staleVersion();
        }
        Map<String, Object> before = snapshot(user);
        boolean active = request.active();
        Set<Role> roles = request.roles();
        boolean rolesChanged = !roles.equals(user.getRoles());

        boolean isActiveManager = user.isActive() && user.getRoles().contains(Role.MANAGEMENT);
        boolean staysActiveManager = active && roles.contains(Role.MANAGEMENT);
        if (isActiveManager && !staysActiveManager) {
            // Lock all active managers first, then count: two simultaneous demotions queue here, and the
            // second one sees the first one's committed result.
            long others = users.lockActiveWithRole(Role.MANAGEMENT).stream()
                    .filter(m -> !m.getId().equals(user.getId())).count();
            if (others == 0) {
                throw new ApiException(HttpStatus.CONFLICT, "LAST_MANAGER",
                        "At least one active user must keep the Management role.");
            }
        }

        boolean endSessions = (user.isActive() && !active) || rolesChanged;
        user.setFullName(request.fullName().trim());
        user.setRoles(roles);
        user.setActive(active);
        users.saveAndFlush(user);
        if (endSessions) {
            endSessionsOf(user.getUsername());
        }
        audit.record("USER", user.getId(), "UPDATE", before, snapshot(user));
        return UserResponse.of(user);
    }

    @Transactional
    public void resetPassword(long id, ResetPasswordRequest request) {
        AppUser user = find(id);
        passwordPolicy.check(user.getUsername(), request.newPassword());
        user.setPasswordHash(encoder.encode(request.newPassword()));
        user.setMustChangePassword(true);
        users.saveAndFlush(user);
        endSessionsOf(user.getUsername());
        audit.record("USER", user.getId(), "RESET_PASSWORD", snapshot(user), snapshot(user));
    }

    /**
     * Session deletes run in their own transactions (Spring Session JDBC uses REQUIRES_NEW), so they must wait
     * until this transaction has committed: a rolled-back change must not log anyone out, and the user's state
     * is already final when the sessions go.
     */
    private void endSessionsOf(String username) {
        endSessionsOf(username, Set.of());
    }

    /** As above, but sessions whose id is in {@code keep} (the caller's own) survive. */
    public void endSessionsOf(String username, Set<String> keep) {
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                try {
                    sessions.findByPrincipalName(username).keySet().stream()
                            .filter(id -> !keep.contains(id)).forEach(sessions::deleteById);
                } catch (RuntimeException e) {
                    log.error("Could not end sessions of user {} after commit", username, e);
                }
            }
        });
    }

    private static boolean isUsernameConflict(DataIntegrityViolationException e) {
        String message = e.getMostSpecificCause().getMessage();
        return message != null && message.contains("app_user_username_key");
    }

    private AppUser find(long id) {
        return users.findById(id).orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "User not found."));
    }

    /** Audit shape: no password material, roles as a sorted list so before/after compare stably. */
    private static Map<String, Object> snapshot(AppUser u) {
        return Map.of("username", u.getUsername(), "fullName", u.getFullName(),
                "roles", u.getRoles().stream().map(Role::name).sorted().toList(), "active", u.isActive());
    }

    private static String likePattern(String q) {
        if (q == null || q.isBlank()) {
            return "%";
        }
        String escaped = q.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escaped + "%";
    }

    private static ApiException usernameTaken() {
        return new ApiException(HttpStatus.CONFLICT, "USERNAME_TAKEN", "That username is already in use.");
    }

    private static ApiException staleVersion() {
        return new ApiException(HttpStatus.CONFLICT, "STALE_VERSION",
                "This user was changed by someone else. Reload and try again.");
    }
}
