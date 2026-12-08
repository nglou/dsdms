package com.dsdms.customer.dto;

import com.dsdms.customer.CustomerAddress;

public record AddressResponse(long id, String label, String address, String contactPerson, String phone,
        boolean active, int version) {

    public static AddressResponse of(CustomerAddress a) {
        return new AddressResponse(a.getId(), a.getLabel(), a.getAddress(), a.getContactPerson(), a.getPhone(),
                a.isActive(), a.getVersion());
    }
}
