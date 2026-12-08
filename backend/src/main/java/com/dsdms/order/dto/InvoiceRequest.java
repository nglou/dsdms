package com.dsdms.order.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

public record InvoiceRequest(@NotBlank @Size(max = 50) String invoiceNo, @NotNull LocalDate invoiceDate,
        @NotNull Integer version) {
}
