package com.dsdms.user.dto;

import com.dsdms.user.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record CreateUserRequest(
        @NotBlank String username,
        @NotBlank @Size(max = 200) String fullName,
        @NotEmpty Set<@NotNull Role> roles,
        @NotBlank @Size(max = 200) String initialPassword) {

    @Override
    public String toString() {
        return "CreateUserRequest[username=" + username + ", fullName=" + fullName + ", roles=" + roles
                + ", initialPassword=***]";
    }
}
