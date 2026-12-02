package com.dsdms.common;

import org.springframework.security.core.Authentication;

/** Role checks on the caller, for code that decides what to show rather than whether to allow. */
public final class Roles {

    private Roles() {
    }

    /** True when the caller holds {@code role} (given without the ROLE_ prefix, e.g. "MANAGEMENT"). */
    public static boolean has(Authentication auth, String role) {
        String authority = "ROLE_" + role;
        return auth != null && auth.getAuthorities().stream().anyMatch(g -> authority.equals(g.getAuthority()));
    }
}
