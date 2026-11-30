package com.dsdms.customer.dto;

import com.dsdms.customer.PaymentTerm;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** {@code addresses} is used on create only; {@code active} and {@code version} on update only. */
public record CustomerRequest(
        @NotBlank @Size(max = 200) String name,
        @Size(max = 200) String contactPerson,
        @Size(max = 50) String phone,
        @Email @Size(max = 200) String email,
        @Size(max = 500) String officeAddress,
        @Size(max = 50) String taxId,
        @NotNull PaymentTerm defaultPaymentTerm,
        Integer defaultPostpaidDays,
        Boolean active,
        @Size(max = 1000) String notes,
        List<@Valid AddressRequest> addresses,
        Integer version) {
}
