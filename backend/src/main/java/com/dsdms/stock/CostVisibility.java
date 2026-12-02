package com.dsdms.stock;

import com.dsdms.stock.dto.MovementResponse;
import com.dsdms.stock.dto.StockResponse;
import org.springframework.security.core.Authentication;

/** Who may see cost data (D31, spec 4.8): average cost and stock value for Management; receipt prices also for Inventory. */
public final class CostVisibility {

    private CostVisibility() {
    }

    public static StockResponse forCaller(StockResponse s, Authentication a) {
        if (has(a, "ROLE_MANAGEMENT")) {
            return s;
        }
        return new StockResponse(s.onHand(), s.committed(), s.available(), s.oversold(), s.recountNeeded(), null, null,
                s.confirmableLitres(), s.priceReviewOpen());
    }

    public static MovementResponse forCaller(MovementResponse m, Authentication a) {
        boolean management = has(a, "ROLE_MANAGEMENT");
        boolean prices = management || has(a, "ROLE_INVENTORY");
        // Free text can carry cost ("receipt was 58.50 not 85.50"): a cost-reset reason is Management's, receipt notes
        // follow the receipt prices.
        String reason = m.type() == MovementType.COST_RESET && !management ? null : m.reason();
        String notes = m.type() == MovementType.RECEIPT && !prices ? null : m.notes();
        return new MovementResponse(m.id(), m.createdAt(), m.type(), m.onHandDelta(), m.committedDelta(),
                m.onHandAfter(), m.committedAfter(), m.orderId(), m.orderNo(), m.reference(), reason, notes,
                m.receiptMode(), prices ? m.purchasePrice() : null, prices ? m.pickupCost() : null,
                prices ? m.landedCost() : null, management ? m.avgCostAfter() : null, m.createdByName());
    }

    private static boolean has(Authentication a, String role) {
        return a != null && a.getAuthorities().stream().anyMatch(g -> role.equals(g.getAuthority()));
    }
}
