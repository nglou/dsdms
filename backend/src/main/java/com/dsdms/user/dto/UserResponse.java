package com.dsdms.user.dto;

import com.dsdms.user.AppUser;
import com.dsdms.user.Role;

import java.time.Instant;
import java.util.Set;
import java.util.TreeSet;

public record UserResponse(Long id, String username, String fullName, Set<Role> roles, boolean active,
        boolean mustChangePassword, Instant lastLoginAt, int version) {

    public static UserResponse of(AppUser u) {
        return new UserResponse(u.getId(), u.getUsername(), u.getFullName(), new TreeSet<>(u.getRoles()),
                u.isActive(), u.isMustChangePassword(), u.getLastLoginAt(), u.getVersion());
    }
}
