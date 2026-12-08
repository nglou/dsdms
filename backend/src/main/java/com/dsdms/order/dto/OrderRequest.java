package com.dsdms.order.dto;

import com.dsdms.customer.PaymentTerm;
import com.dsdms.order.PaymentMethod;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;
import java.time.LocalDate;

/**
 * Create and edit. {@code version} is required on edit only; {@code expectedUnitPrice} when {@code confirm} is true.
 * {@code submit} sends the saved order to Management; {@code confirm} and {@code submit} are exclusive.
 */
public record OrderRequest(
        @NotNull Long customerId,
        @NotNull Long deliveryAddressId,
        @NotNull @Positive @Max(10_000_000) Integer quantityLitres,
        @NotNull LocalDate requestedDeliveryDate,
        @NotNull PaymentTerm paymentTerm,
        Integer postpaidDays,
        @NotNull PaymentMethod expectedPaymentMethod,
        Boolean invoiceRequested,
        @Size(max = 1000) String notes,
        Boolean confirm,
        Boolean submit,
        BigDecimal expectedUnitPrice,
        Integer version) {

    /** Jackson 3 refuses a missing primitive, so the flags are wrappers that default to false. */
    public OrderRequest {
        invoiceRequested = Boolean.TRUE.equals(invoiceRequested);
        confirm = Boolean.TRUE.equals(confirm);
        submit = Boolean.TRUE.equals(submit);
    }
}
