package com.dsdms.customer.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** {@code active} and {@code version} apply to updates only; a new address is always active. */
public record AddressRequest(
        @NotBlank @Size(max = 100) String label,
        @NotBlank @Size(max = 500) String address,
        @Size(max = 200) String contactPerson,
        @Size(max = 50) String phone,
        Boolean active,
        Integer version) {
}
