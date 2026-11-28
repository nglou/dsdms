package com.dsdms.user;

import com.dsdms.common.ApiException;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/** Password rules (D24): at least 8 characters, not the username, not a common password. */
@Component
public class PasswordPolicy {

    static final int MIN_LENGTH = 8;
    /** bcrypt ignores or rejects anything beyond 72 bytes. */
    public static final int MAX_BYTES = 72;

    private final Set<String> common;

    public PasswordPolicy() {
        Set<String> loaded = new HashSet<>();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(
                new ClassPathResource("security/common-passwords.txt").getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                String entry = line.trim();
                if (!entry.isEmpty() && !entry.startsWith("#")) {
                    loaded.add(entry.toLowerCase(Locale.ROOT));
                }
            }
        } catch (IOException e) {
            throw new UncheckedIOException("Cannot read security/common-passwords.txt", e);
        }
        this.common = Set.copyOf(loaded);
    }

    public void check(String username, String password) {
        if (password == null || password.length() < MIN_LENGTH) {
            throw weak("Password must be at least " + MIN_LENGTH + " characters.");
        }
        if (password.getBytes(StandardCharsets.UTF_8).length > MAX_BYTES) {
            throw weak("Password must be at most " + MAX_BYTES + " bytes (about 72 characters).");
        }
        if (username != null && password.equalsIgnoreCase(username)) {
            throw weak("Password must not be the same as the username.");
        }
        if (common.contains(password.toLowerCase(Locale.ROOT))) {
            throw weak("Password is too common. Choose a less predictable one.");
        }
    }

    private static ApiException weak(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "WEAK_PASSWORD", detail);
    }
}
