package com.dsdms.common;

import org.springframework.http.HttpStatus;

/** The optimistic-lock check every versioned update starts with. */
public final class Versions {

    private Versions() {
    }

    /**
     * A missing version is a 400; a different one is a 409 STALE_VERSION naming the kind of record
     * ("This {noun} was changed by someone else. Reload and try again.").
     */
    public static void check(Integer requested, int current, String noun) {
        if (requested == null) {
            throw ApiException.validation("version is required.");
        }
        if (requested != current) {
            throw new ApiException(HttpStatus.CONFLICT, "STALE_VERSION",
                    "This " + noun + " was changed by someone else. Reload and try again.");
        }
    }
}
