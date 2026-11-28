package com.dsdms.user;

import com.dsdms.audit.AuditService;
import com.dsdms.common.ApiException;
import com.dsdms.common.AppProperties;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Set;

/**
 * Creates the first Management user from {@code app.admin.*} when the database has no users.
 * Does nothing once any user exists, so leaving the variables in place never resets a password.
 */
@Component
public class AdminBootstrap implements ApplicationRunner {

    private final AppUserRepository users;
    private final PasswordEncoder encoder;
    private final AuditService audit;
    private final UsernameNormalizer normalizer;
    private final AppProperties properties;
    private final TransactionTemplate tx;

    public AdminBootstrap(AppUserRepository users, PasswordEncoder encoder, AuditService audit,
            UsernameNormalizer normalizer, AppProperties properties, PlatformTransactionManager txManager) {
        this.users = users;
        this.encoder = encoder;
        this.audit = audit;
        this.normalizer = normalizer;
        this.properties = properties;
        this.tx = new TransactionTemplate(txManager);
    }

    @Override
    public void run(ApplicationArguments args) {
        tx.executeWithoutResult(status -> {
            if (users.count() > 0) {
                return;
            }
            AppProperties.Admin admin = properties.admin();
            if (admin == null || isBlank(admin.username()) || isBlank(admin.password())) {
                throw new IllegalStateException("No users exist. Set DSDMS_ADMIN_USERNAME and DSDMS_ADMIN_PASSWORD "
                        + "to create the first Management user.");
            }
            String username;
            try {
                username = normalizer.normalize(admin.username());
            } catch (ApiException e) {
                throw new IllegalStateException("DSDMS_ADMIN_USERNAME is not a valid username: " + e.getMessage(), e);
            }
            if (admin.password().getBytes(StandardCharsets.UTF_8).length > PasswordPolicy.MAX_BYTES) {
                throw new IllegalStateException("DSDMS_ADMIN_PASSWORD is too long: at most "
                        + PasswordPolicy.MAX_BYTES + " bytes.");
            }
            AppUser user = users.save(new AppUser(username, encoder.encode(admin.password()), "Administrator",
                    Set.of(Role.MANAGEMENT), true));
            audit.record("USER", user.getId(), "BOOTSTRAP", null,
                    Map.of("username", username, "roles", Set.of(Role.MANAGEMENT)));
        });
    }

    private static boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
