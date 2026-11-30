package com.dsdms.customer.dto;

import com.dsdms.customer.Customer;
import com.dsdms.customer.PaymentTerm;

import java.math.BigDecimal;

public record CustomerSummary(long id, String code, String name, String contactPerson, String phone,
        PaymentTerm defaultPaymentTerm, Integer defaultPostpaidDays, BigDecimal priceAdjustment, boolean active) {

    public static CustomerSummary of(Customer c) {
        return new CustomerSummary(c.getId(), c.getCode(), c.getName(), c.getContactPerson(), c.getPhone(),
                c.getDefaultPaymentTerm(), c.getDefaultPostpaidDays(), c.getPriceAdjustment(), c.isActive());
    }
}
