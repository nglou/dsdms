package com.dsdms.customer;

import com.dsdms.common.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

@Entity
@Table(name = "customer_address")
public class CustomerAddress extends AuditableEntity {

    @Column(name = "customer_id", nullable = false, updatable = false)
    private Long customerId;

    @Column(nullable = false)
    private String label;

    @Column(nullable = false)
    private String address;

    @Column(name = "contact_person")
    private String contactPerson;

    @Column
    private String phone;

    @Column(nullable = false)
    private boolean active = true;

    protected CustomerAddress() {
    }

    public CustomerAddress(Long customerId) {
        this.customerId = customerId;
    }

    public Long getCustomerId() { return customerId; }
    public String getLabel() { return label; }
    public void setLabel(String label) { this.label = label; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getContactPerson() { return contactPerson; }
    public void setContactPerson(String contactPerson) { this.contactPerson = contactPerson; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
}
