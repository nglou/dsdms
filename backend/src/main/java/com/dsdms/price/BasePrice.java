package com.dsdms.price;

import com.dsdms.common.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

/** One change in the base price timeline: in force from {@code effectiveFrom} until the next change. */
@Entity
@Table(name = "base_price")
public class BasePrice extends AuditableEntity {

    @Column(name = "effective_from", nullable = false, unique = true)
    private Instant effectiveFrom;

    @Column(name = "base_price", nullable = false, precision = 12, scale = 4)
    private BigDecimal basePrice;

    @Column
    private String notes;

    protected BasePrice() {
    }

    public BasePrice(Instant effectiveFrom, BigDecimal basePrice, String notes) {
        this.effectiveFrom = effectiveFrom;
        this.basePrice = basePrice;
        this.notes = notes;
    }

    public Instant getEffectiveFrom() { return effectiveFrom; }
    public void setEffectiveFrom(Instant effectiveFrom) { this.effectiveFrom = effectiveFrom; }
    public BigDecimal getBasePrice() { return basePrice; }
    public void setBasePrice(BigDecimal basePrice) { this.basePrice = basePrice; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
