package com.dsdms.order.dto;

import jakarta.validation.constraints.NotNull;

public record VersionRequest(@NotNull Integer version) {
}
