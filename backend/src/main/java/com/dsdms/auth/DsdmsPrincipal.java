package com.dsdms.auth;

import com.dsdms.user.AppUser;
import com.dsdms.user.Role;
import org.springframework.security.core.CredentialsContainer;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;

import java.io.Serial;
import java.util.Collection;
import java.util.HashSet;
import java.util.Set;

/**
 * The logged-in user as stored in the session. {@link #getUsername()} is the normalized username (also the
 * session principal-name index). The password hash is erased after authentication and never stored in the session.
 */
public final class DsdmsPrincipal implements UserDetails, CredentialsContainer {

    @Serial
    private static final long serialVersionUID = 1L;

    private final Long userId;
    private final String username;
    private String passwordHash;
    private final String fullName;
    private final boolean active;
    private final boolean mustChangePassword;
    private final HashSet<Role> roles;

    public DsdmsPrincipal(Long userId, String username, String passwordHash, String fullName, boolean active,
            boolean mustChangePassword, Set<Role> roles) {
        this.userId = userId;
        this.username = username;
        this.passwordHash = passwordHash;
        this.fullName = fullName;
        this.active = active;
        this.mustChangePassword = mustChangePassword;
        this.roles = new HashSet<>(roles);
    }

    public static DsdmsPrincipal of(AppUser u) {
        return new DsdmsPrincipal(u.getId(), u.getUsername(), u.getPasswordHash(), u.getFullName(), u.isActive(),
                u.isMustChangePassword(), u.getRoles());
    }

    public Long userId() { return userId; }
    public String fullName() { return fullName; }
    public boolean mustChangePassword() { return mustChangePassword; }
    public Set<Role> roles() { return Set.copyOf(roles); }

    @Override
    public Collection<? extends GrantedAuthority> getAuthorities() {
        return roles.stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r.name())).toList();
    }

    @Override public String getPassword() { return passwordHash; }
    @Override public String getUsername() { return username; }
    @Override public boolean isEnabled() { return active; }

    @Override
    public void eraseCredentials() {
        this.passwordHash = null;
    }

    @Override
    public String toString() {
        return "DsdmsPrincipal[" + username + "]";
    }
}
