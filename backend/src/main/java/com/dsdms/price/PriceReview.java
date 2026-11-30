package com.dsdms.price;

import com.dsdms.common.AuditableEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

/** Opened by a fuel receipt; litres bought at the old cost may still sell at the old price until it closes. */
@Entity
@Table(name = "price_review")
public class PriceReview extends AuditableEntity {

    @Column(name = "opened_at", nullable = false, updatable = false)
    private Instant openedAt;

    @Column(name = "opened_by_movement_id", nullable = false, updatable = false)
    private Long openedByMovementId;

    @Column(name = "base_price_at_open", precision = 12, scale = 4, updatable = false)
    private BigDecimal basePriceAtOpen;

    @Column(name = "avg_cost_before", precision = 12, scale = 4, updatable = false)
    private BigDecimal avgCostBefore;

    @Column(name = "old_price_litres_start", nullable = false, updatable = false)
    private int oldPriceLitresStart;

    @Column(name = "old_price_litres_remaining", nullable = false)
    private int oldPriceLitresRemaining;

    @Column(name = "uncosted_litres", nullable = false, updatable = false)
    private int uncostedLitres;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by")
    private Long closedBy;

    @Enumerated(EnumType.STRING)
    @Column(name = "close_action")
    private CloseAction closeAction;

    protected PriceReview() {
    }

    public PriceReview(Instant openedAt, long openedByMovementId, BigDecimal basePriceAtOpen,
            BigDecimal avgCostBefore, int oldPriceLitres, int uncostedLitres) {
        this.openedAt = openedAt;
        this.openedByMovementId = openedByMovementId;
        this.basePriceAtOpen = basePriceAtOpen;
        this.avgCostBefore = avgCostBefore;
        this.oldPriceLitresStart = oldPriceLitres;
        this.oldPriceLitresRemaining = oldPriceLitres;
        this.uncostedLitres = uncostedLitres;
    }

    public Instant getOpenedAt() { return openedAt; }
    public Long getOpenedByMovementId() { return openedByMovementId; }
    public BigDecimal getBasePriceAtOpen() { return basePriceAtOpen; }
    public BigDecimal getAvgCostBefore() { return avgCostBefore; }
    public int getOldPriceLitresStart() { return oldPriceLitresStart; }
    public int getOldPriceLitresRemaining() { return oldPriceLitresRemaining; }
    public void setOldPriceLitresRemaining(int remaining) { this.oldPriceLitresRemaining = remaining; }
    public int getUncostedLitres() { return uncostedLitres; }
    public Instant getClosedAt() { return closedAt; }
    public Long getClosedBy() { return closedBy; }
    public CloseAction getCloseAction() { return closeAction; }

    public void close(Instant at, Long by, CloseAction action) {
        this.closedAt = at;
        this.closedBy = by;
        this.closeAction = action;
    }
}
