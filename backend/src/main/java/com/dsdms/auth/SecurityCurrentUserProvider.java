package com.dsdms.auth;

import com.dsdms.audit.CurrentUserProvider;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.Optional;

/** The audit "who": the id of the authenticated {@link DsdmsPrincipal}, empty when nobody is logged in. */
@Component
class SecurityCurrentUserProvider implements CurrentUserProvider {

    @Override
    public Optional<Long> currentUserId() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.isAuthenticated() && auth.getPrincipal() instanceof DsdmsPrincipal p) {
            return Optional.of(p.userId());
        }
        return Optional.empty();
    }
}
