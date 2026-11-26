package com.dsdms.auth.dto;

import com.dsdms.auth.DsdmsPrincipal;
import com.dsdms.user.Role;

import java.util.Set;

public record MeResponse(Long id, String username, String fullName, Set<Role> roles, boolean mustChangePassword) {

    public static MeResponse from(DsdmsPrincipal p) {
        return new MeResponse(p.userId(), p.getUsername(), p.fullName(), p.roles(), p.mustChangePassword());
    }
}
