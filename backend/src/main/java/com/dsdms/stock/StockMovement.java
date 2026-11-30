package com.dsdms.stock;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

/** One row of the append-only stock log, with the running totals after it. Not audited (it is its own log). */
@Entity
@Table(name = "stock_movement")
public class StockMovement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "movement_type", nullable = false)
    private MovementType type;

    @Column(name = "on_hand_delta", nullable = false)
    private int onHandDelta;

    @Column(name = "committed_delta", nullable = false)
    private int committedDelta;

    @Column(name = "order_id")
    private Long orderId;

    private String reference;
    private String reason;
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(name = "receipt_mode")
    private ReceiptMode receiptMode;

    @Column(name = "purchase_price", precision = 12, scale = 4)
    private BigDecimal purchasePrice;

    @Column(name = "pickup_cost", precision = 12, scale = 4)
    private BigDecimal pickupCost;

    @Column(name = "landed_cost", precision = 12, scale = 4)
    private BigDecimal landedCost;

    @Column(name = "avg_cost_after", precision = 12, scale = 4)
    private BigDecimal avgCostAfter;

    @Column(name = "on_hand_after", nullable = false)
    private int onHandAfter;

    @Column(name = "committed_after", nullable = false)
    private int committedAfter;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "created_by", updatable = false)
    private Long createdBy;

    protected StockMovement() {
    }

    /** Totals and average are taken from {@code after}, the level as it stands once the change is applied. */
    public StockMovement(MovementType type, int onHandDelta, int committedDelta, Long orderId, StockLevel after,
            Instant createdAt, Long createdBy) {
        this.type = type;
        this.onHandDelta = onHandDelta;
        this.committedDelta = committedDelta;
        this.orderId = orderId;
        this.onHandAfter = after.getOnHand();
        this.committedAfter = after.getCommitted();
        this.avgCostAfter = after.getAvgCost();
        this.createdAt = createdAt;
        this.createdBy = createdBy;
    }

    public Long getId() { return id; }
    public MovementType getType() { return type; }
    public int getOnHandDelta() { return onHandDelta; }
    public int getCommittedDelta() { return committedDelta; }
    public Long getOrderId() { return orderId; }
    public String getReference() { return reference; }
    public void setReference(String reference) { this.reference = reference; }
    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public ReceiptMode getReceiptMode() { return receiptMode; }
    public void setReceiptMode(ReceiptMode receiptMode) { this.receiptMode = receiptMode; }
    public BigDecimal getPurchasePrice() { return purchasePrice; }
    public void setPurchasePrice(BigDecimal purchasePrice) { this.purchasePrice = purchasePrice; }
    public BigDecimal getPickupCost() { return pickupCost; }
    public void setPickupCost(BigDecimal pickupCost) { this.pickupCost = pickupCost; }
    public BigDecimal getLandedCost() { return landedCost; }
    public void setLandedCost(BigDecimal landedCost) { this.landedCost = landedCost; }
    public BigDecimal getAvgCostAfter() { return avgCostAfter; }
    public int getOnHandAfter() { return onHandAfter; }
    public int getCommittedAfter() { return committedAfter; }
    public Instant getCreatedAt() { return createdAt; }
    public Long getCreatedBy() { return createdBy; }
}
