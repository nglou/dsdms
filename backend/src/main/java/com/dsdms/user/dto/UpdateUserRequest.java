package com.dsdms.user.dto;

import com.dsdms.user.Role;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.Set;

public record UpdateUserRequest(
        @NotBlank @Size(max = 200) String fullName,
        @NotEmpty Set<@NotNull Role> roles,
        @NotNull Boolean active,
        @NotNull Integer version) {
}
