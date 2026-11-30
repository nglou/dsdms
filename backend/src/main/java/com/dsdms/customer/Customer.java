package com.dsdms.customer;

import com.dsdms.common.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.math.BigDecimal;

@Entity
@Table(name = "customer")
public class Customer extends AuditableEntity {

    @Column(nullable = false, unique = true, updatable = false)
    private String code;

    @Column(nullable = false)
    private String name;

    @Column(name = "contact_person")
    private String contactPerson;

    @Column
    private String phone;

    @Column
    private String email;

    @Column(name = "office_address")
    private String officeAddress;

    @Column(name = "tax_id")
    private String taxId;

    @Enumerated(EnumType.STRING)
    @Column(name = "default_payment_term", nullable = false)
    private PaymentTerm defaultPaymentTerm;

    @Column(name = "default_postpaid_days")
    private Integer defaultPostpaidDays;

    @Column(name = "price_adjustment", nullable = false, precision = 12, scale = 4)
    private BigDecimal priceAdjustment = BigDecimal.ZERO.setScale(4);

    @Column(nullable = false)
    private boolean active = true;

    @Column
    private String notes;

    protected Customer() {
    }

    public Customer(String code) {
        this.code = code;
    }

    public String getCode() { return code; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getContactPerson() { return contactPerson; }
    public void setContactPerson(String contactPerson) { this.contactPerson = contactPerson; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getOfficeAddress() { return officeAddress; }
    public void setOfficeAddress(String officeAddress) { this.officeAddress = officeAddress; }
    public String getTaxId() { return taxId; }
    public void setTaxId(String taxId) { this.taxId = taxId; }
    public PaymentTerm getDefaultPaymentTerm() { return defaultPaymentTerm; }
    public void setDefaultPaymentTerm(PaymentTerm defaultPaymentTerm) { this.defaultPaymentTerm = defaultPaymentTerm; }
    public Integer getDefaultPostpaidDays() { return defaultPostpaidDays; }
    public void setDefaultPostpaidDays(Integer defaultPostpaidDays) { this.defaultPostpaidDays = defaultPostpaidDays; }
    public BigDecimal getPriceAdjustment() { return priceAdjustment; }
    public void setPriceAdjustment(BigDecimal priceAdjustment) { this.priceAdjustment = priceAdjustment; }
    public boolean isActive() { return active; }
    public void setActive(boolean active) { this.active = active; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
