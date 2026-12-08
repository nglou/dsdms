package com.dsdms.customer.dto;

import com.dsdms.customer.Customer;
import com.dsdms.customer.CustomerAddress;
import com.dsdms.customer.PaymentTerm;

import java.math.BigDecimal;
import java.util.List;

public record CustomerResponse(long id, String code, String name, String contactPerson, String phone,
        PaymentTerm defaultPaymentTerm, Integer defaultPostpaidDays, BigDecimal priceAdjustment, boolean active,
        String email, String officeAddress, String taxId, String notes, List<AddressResponse> addresses,
        int version) {

    public static CustomerResponse of(Customer c, List<CustomerAddress> addresses) {
        return new CustomerResponse(c.getId(), c.getCode(), c.getName(), c.getContactPerson(), c.getPhone(),
                c.getDefaultPaymentTerm(), c.getDefaultPostpaidDays(), c.getPriceAdjustment(), c.isActive(),
                c.getEmail(), c.getOfficeAddress(), c.getTaxId(), c.getNotes(),
                addresses.stream().map(AddressResponse::of).toList(), c.getVersion());
    }
}
