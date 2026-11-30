package com.dsdms.stock;

import com.dsdms.price.PriceReview;
import com.dsdms.setting.SettingService;
import org.springframework.stereotype.Service;

import java.util.EnumSet;
import java.util.Optional;
import java.util.Set;

/** The selling limits (D33): the oversell tolerance and the old-price litres of an open price review. */
@Service
public class SellingLimitService {

    private final SettingService settings;

    public SellingLimitService(SettingService settings) {
        this.settings = settings;
    }

    /** Reasons an order of {@code litres} needs approval. {@code locked} is the stock level the caller holds locked. */
    public Set<ApprovalReason> check(int litres, StockLevel locked, Optional<PriceReview> open) {
        Set<ApprovalReason> reasons = EnumSet.noneOf(ApprovalReason.class);
        long limit = (long) locked.getOnHand() + settings.oversellTolerance();
        if ((long) locked.getCommitted() + litres > limit) {
            reasons.add(ApprovalReason.OVERSELL);
        }
        if (open.isPresent() && litres > open.get().getOldPriceLitresRemaining()) {
            reasons.add(ApprovalReason.PRICE_REVIEW);
        }
        return reasons;
    }

    /** The most litres an order can have and still be confirmed without approval. */
    public int confirmableLitres(StockLevel level, Optional<PriceReview> open) {
        long room = (long) level.getOnHand() + settings.oversellTolerance() - level.getCommitted();
        long capped = open.map(r -> Math.min(room, (long) r.getOldPriceLitresRemaining())).orElse(room);
        return (int) Math.max(0, capped);
    }
}
