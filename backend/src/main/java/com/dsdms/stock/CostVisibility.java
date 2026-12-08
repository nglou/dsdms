package com.dsdms.stock;

import com.dsdms.common.Roles;
import com.dsdms.stock.dto.MovementResponse;
import com.dsdms.stock.dto.StockResponse;
import org.springframework.security.core.Authentication;

/** Who may see cost data (D31, spec 4.8): average cost and stock value for Management; receipt prices also for Inventory. */
public final class CostVisibility {

    private CostVisibility() {
    }

    public static StockResponse forCaller(StockResponse s, Authentication a) {
        return Roles.has(a, "MANAGEMENT") ? s : s.withoutCost();
    }

    public static MovementResponse forCaller(MovementResponse m, Authentication a) {
        boolean management = Roles.has(a, "MANAGEMENT");
        MovementResponse visible = management ? m : m.withoutAverageCost();
        return management || Roles.has(a, "INVENTORY") ? visible : visible.withoutReceiptPrices();
    }
}
