package com.dsdms.price;

import com.dsdms.audit.AuditService;
import com.dsdms.audit.CurrentUserProvider;
import com.dsdms.common.ApiException;
import com.dsdms.common.BusinessClock;
import com.dsdms.price.dto.PriceReviewResponse;
import com.dsdms.stock.FuelReceivedEvent;
import com.dsdms.stock.StockLevelRepository;
import com.dsdms.stock.StockMovement;
import com.dsdms.stock.MovementType;
import com.dsdms.stock.StockMovementRepository;
import org.springframework.context.event.EventListener;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * The price review a fuel receipt opens (D32, D33): until a manager sets or keeps the price, only the litres
 * bought at the old cost may be confirmed without approval. Lock order is order row, stock_level, price_review.
 */
@Service
public class PriceReviewService {

    private static final String ENTITY = "PRICE_REVIEW";

    private final PriceReviewRepository reviews;
    private final BasePriceRepository prices;
    private final StockLevelRepository levels;
    private final StockMovementRepository movements;
    private final AuditService audit;
    private final CurrentUserProvider currentUser;
    private final BusinessClock clock;

    public PriceReviewService(PriceReviewRepository reviews, BasePriceRepository prices, StockLevelRepository levels,
            StockMovementRepository movements, AuditService audit, CurrentUserProvider currentUser,
            BusinessClock clock) {
        this.reviews = reviews;
        this.prices = prices;
        this.levels = levels;
        this.movements = movements;
        this.audit = audit;
        this.currentUser = currentUser;
        this.clock = clock;
    }

    /** Runs inside the receipt transaction. While a review is open a further receipt changes nothing (spec 4.4). */
    @EventListener
    @Transactional(propagation = Propagation.MANDATORY)
    public void onFuelReceived(FuelReceivedEvent e) {
        if (reviews.findOpenForUpdate().isPresent()) {
            return;
        }
        int oldPriceLitres = Math.max(0, e.onHandBefore() - e.committedBefore());
        int uncosted = e.avgCostBefore() == null ? Math.max(0, e.onHandBefore()) : 0;
        BigDecimal basePrice = currentPrice().orElse(null);
        reviews.saveAndFlush(new PriceReview(clock.nowMicros(), e.movementId(), basePrice,
                e.avgCostBefore(), oldPriceLitres, uncosted));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<PriceReview> lockOpen() {
        return reviews.findOpenForUpdate();
    }

    /** Takes litres from the old-price allowance. Callers check {@code litres <= remaining} first when it must fit. */
    @Transactional(propagation = Propagation.MANDATORY)
    public int take(PriceReview open, int litres, boolean mustFit) {
        if (mustFit && litres > open.getOldPriceLitresRemaining()) {
            throw new IllegalStateException("Only " + open.getOldPriceLitresRemaining()
                    + " old-price litres remain, " + litres + " requested.");
        }
        int taken = Math.min(litres, open.getOldPriceLitresRemaining());
        open.setOldPriceLitresRemaining(open.getOldPriceLitresRemaining() - taken);
        return taken;
    }

    /** Returns litres to the allowance if that review is still the open one; capped at what it started with. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void giveBack(Long reviewId, int litres) {
        if (reviewId == null) {
            return;
        }
        reviews.findOpenForUpdate().filter(r -> r.getId().equals(reviewId)).ifPresent(r ->
                r.setOldPriceLitresRemaining(Math.min(r.getOldPriceLitresStart(),
                        r.getOldPriceLitresRemaining() + litres)));
    }

    @Transactional(readOnly = true)
    public Optional<PriceReview> open() {
        return reviews.findOpen();
    }

    @Transactional(readOnly = true)
    public Optional<PriceReviewResponse> current() {
        return open().map(this::response);
    }

    /** Called when a price takes effect now. A scheduled change leaves the review open. */
    @Transactional
    public void closeIfOpen(CloseAction action) {
        reviews.findOpenForUpdate().ifPresent(r -> close(r, action));
    }

    @Transactional
    public PriceReviewResponse keep() {
        PriceReview r = reviews.findOpenForUpdate().orElseThrow(() -> new ApiException(HttpStatus.CONFLICT,
                "NO_PRICE_REVIEW", "There is no price review to close."));
        if (currentPrice().isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "NO_BASE_PRICE", "No base price has been set yet.");
        }
        close(r, CloseAction.KEPT);
        return response(r);
    }

    private void close(PriceReview r, CloseAction action) {
        r.close(clock.nowMicros(), currentUser.currentUserIdOrNull(), action);
        reviews.saveAndFlush(r);
        Map<String, Object> after = new LinkedHashMap<>();
        after.put("closeAction", action.name());
        after.put("basePrice", currentPrice().orElse(null));
        audit.record(ENTITY, r.getId(), "CLOSE", null, after);
    }

    private Optional<BigDecimal> currentPrice() {
        return prices.findFirstByEffectiveFromLessThanEqualOrderByEffectiveFromDesc(clock.nowMicros())
                .map(BasePrice::getBasePrice);
    }

    @Transactional(readOnly = true)
    public PriceReviewResponse response(PriceReview r) {
        BigDecimal avgNow = levels.level().getAvgCost();
        BigDecimal baseNow = currentPrice().orElse(null);
        BigDecimal margin = avgNow == null || baseNow == null ? null : baseNow.subtract(avgNow);
        String reference = movements.findById(r.getOpenedByMovementId()).map(StockMovement::getReference).orElse(null);
        long from = r.getOpenedByMovementId();
        int receipts = (int) movements.countByTypeAndIdGreaterThanEqual(MovementType.RECEIPT, from);
        Optional<StockMovement> latest = movements.findFirstByTypeAndIdGreaterThanEqualOrderByIdDesc(
                MovementType.RECEIPT, from);
        return new PriceReviewResponse(r.getId(), r.getOpenedAt(), reference, r.getAvgCostBefore(), avgNow,
                r.getBasePriceAtOpen(), baseNow, margin, r.getOldPriceLitresStart(), r.getOldPriceLitresRemaining(),
                r.getUncostedLitres(), receipts, latest.map(StockMovement::getCreatedAt).orElse(r.getOpenedAt()),
                latest.map(StockMovement::getReference).orElse(reference));
    }
}
