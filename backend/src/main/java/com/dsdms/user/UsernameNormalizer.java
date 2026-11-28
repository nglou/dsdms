package com.dsdms.user;

import com.dsdms.common.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.Locale;
import java.util.regex.Pattern;

/** The single place that defines what a username looks like: trimmed, lower-case, 3-50 of a-z 0-9 . _ - */
@Component
public class UsernameNormalizer {

    private static final Pattern VALID = Pattern.compile("^[a-z0-9._-]{3,50}$");

    public String normalize(String raw) {
        String normalized = raw == null ? "" : raw.trim().toLowerCase(Locale.ROOT);
        if (!VALID.matcher(normalized).matches()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_USERNAME",
                    "Username must be 3 to 50 characters: letters, digits, dot, underscore or hyphen.");
        }
        return normalized;
    }
}
