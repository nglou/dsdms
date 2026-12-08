package com.dsdms.stock;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import java.math.BigDecimal;

/** The single counter row (id = 1): on hand, committed and the weighted average cost. Not audited. */
@Entity
@Table(name = "stock_level")
public class StockLevel {

    @Id
    private Short id;

    @Column(name = "on_hand", nullable = false)
    private int onHand;

    @Column(nullable = false)
    private int committed;

    @Column(name = "avg_cost", precision = 12, scale = 4)
    private BigDecimal avgCost;

    @Version
    private int version;

    protected StockLevel() {
    }

    public int getOnHand() { return onHand; }
    public void setOnHand(int onHand) { this.onHand = onHand; }
    public int getCommitted() { return committed; }
    public void setCommitted(int committed) { this.committed = committed; }
    public BigDecimal getAvgCost() { return avgCost; }
    public void setAvgCost(BigDecimal avgCost) { this.avgCost = avgCost; }
}
