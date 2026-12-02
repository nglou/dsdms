package com.dsdms.stock;

import com.dsdms.audit.CurrentUserProvider;
import com.dsdms.common.ApiException;
import com.dsdms.common.AppProperties;
import com.dsdms.common.BusinessClock;
import com.dsdms.common.PageResponse;
import com.dsdms.order.SalesOrder;
import com.dsdms.order.SalesOrderRepository;
import com.dsdms.price.PriceReviewRepository;
import com.dsdms.stock.dto.CostResetRequest;
import com.dsdms.stock.dto.MovementResponse;
import com.dsdms.stock.dto.ReceiptRequest;
import com.dsdms.stock.dto.StockAdjustmentRequest;
import com.dsdms.stock.dto.StockResponse;
import com.dsdms.stock.dto.VerifyResponse;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Stock on hand, committed litres, the movement log and the weighted average cost (D31-D33).
 * Every changing method locks the single stock_level row first, so concurrent changes serialise and the
 * running totals on each movement are exact. They join the caller's transaction.
 */
@Service
public class StockService {

    static final int MAX_PAGE_SIZE = 200;
    private static final BigDecimal MAX_LANDED = new BigDecimal("100000000");
    private static final Instant FAR_PAST = Instant.parse("1970-01-01T00:00:00Z");
    private static final Instant FAR_FUTURE = Instant.parse("3000-01-01T00:00:00Z");

    private final StockLevelRepository levels;
    private final StockMovementRepository movements;
    private final AppUserRepository users;
    private final CurrentUserProvider currentUser;
    private final BusinessClock clock;
    private final ZoneId zone;
    private final ApplicationEventPublisher events;
    private final PriceReviewRepository reviews;
    private final SellingLimitService limits;
    private final SalesOrderRepository orders;

    public StockService(StockLevelRepository levels, StockMovementRepository movements, AppUserRepository users,
            CurrentUserProvider currentUser, BusinessClock clock, AppProperties props,
            ApplicationEventPublisher events, PriceReviewRepository reviews, SellingLimitService limits,
            SalesOrderRepository orders) {
        this.levels = levels;
        this.movements = movements;
        this.users = users;
        this.currentUser = currentUser;
        this.clock = clock;
        this.zone = props.timezone();
        this.events = events;
        this.reviews = reviews;
        this.limits = limits;
        this.orders = orders;
    }

    /** The locked level row, for callers that must check a limit before they commit litres (Task 11). */
    @Transactional(propagation = Propagation.MANDATORY)
    public StockLevel lockLevel() {
        return levels.lockLevel();
    }

    @Transactional(readOnly = true)
    public StockResponse current() {
        StockLevel l = levels.level();
        var open = reviews.findOpen();
        BigDecimal value = l.getAvgCost() == null ? null
                : l.getAvgCost().multiply(BigDecimal.valueOf(l.getOnHand())).setScale(2, RoundingMode.HALF_UP);
        return new StockResponse(l.getOnHand(), l.getCommitted(), l.getOnHand() - l.getCommitted(),
                Math.max(0, l.getCommitted() - l.getOnHand()), l.getOnHand() < 0, l.getAvgCost(), value,
                limits.confirmableLitres(l, open), open.isPresent());
    }

    @Transactional
    public MovementResponse receive(ReceiptRequest r) {
        BigDecimal pickup = r.pickupCost();
        if (r.mode() == ReceiptMode.PICKED_UP && pickup == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_RECEIPT",
                    "A picked-up receipt needs the pickup cost per litre.");
        }
        if (r.mode() == ReceiptMode.DELIVERED && pickup != null && pickup.signum() != 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_RECEIPT",
                    "A delivered receipt has no pickup cost.");
        }
        StockLevel l = levels.lockLevel();
        int onHandBefore = l.getOnHand();
        int committedBefore = l.getCommitted();
        BigDecimal avgBefore = l.getAvgCost();
        BigDecimal landed = r.purchasePrice().add(pickup == null ? BigDecimal.ZERO : pickup)
                .setScale(4, RoundingMode.HALF_UP);
        if (landed.compareTo(MAX_LANDED) >= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_RECEIPT",
                    "Purchase price plus pickup cost must be below 100,000,000 per litre.");
        }

        l.setAvgCost(WeightedAverage.next(onHandBefore, avgBefore, r.litres(), landed));
        l.setOnHand(Math.addExact(onHandBefore, r.litres()));
        StockMovement m = new StockMovement(MovementType.RECEIPT, r.litres(), 0, null, l, now(), userId());
        m.setReference(r.reference().trim());
        m.setNotes(blankToNull(r.notes()));
        m.setReceiptMode(r.mode());
        m.setPurchasePrice(r.purchasePrice().setScale(4, RoundingMode.HALF_UP));
        m.setPickupCost(pickup == null ? null : pickup.setScale(4, RoundingMode.HALF_UP));
        m.setLandedCost(landed);
        movements.saveAndFlush(m);
        events.publishEvent(new FuelReceivedEvent(m.getId(), m.getReference(), onHandBefore, committedBefore,
                avgBefore, l.getAvgCost()));
        return response(m);
    }

    @Transactional
    public MovementResponse adjust(StockAdjustmentRequest r) {
        if ((r.deltaLitres() == null) == (r.countedOnHand() == null)) {
            throw invalidAdjustment("Give either a change in litres or a counted quantity, not both or neither.");
        }
        if (r.countedOnHand() != null && r.countedOnHand() < 0) {
            throw invalidAdjustment("The counted quantity cannot be negative.");
        }
        StockLevel l = levels.lockLevel();
        int delta = r.deltaLitres() != null ? r.deltaLitres() : Math.subtractExact(r.countedOnHand(), l.getOnHand());
        if (delta == 0) {
            throw invalidAdjustment("The adjustment changes nothing.");
        }
        int newOnHand = Math.addExact(l.getOnHand(), delta);
        if (newOnHand < 0) {
            throw new ApiException(HttpStatus.CONFLICT, "NEGATIVE_STOCK",
                    "An adjustment cannot take stock on hand below zero.");
        }
        l.setOnHand(newOnHand);
        StockMovement m = new StockMovement(MovementType.ADJUSTMENT, delta, 0, null, l, now(), userId());
        m.setReason(r.reason().trim());
        movements.saveAndFlush(m);
        return response(m);
    }

    @Transactional
    public MovementResponse resetCost(CostResetRequest r) {
        StockLevel l = levels.lockLevel();
        l.setAvgCost(r.avgCost().setScale(4, RoundingMode.HALF_UP));
        StockMovement m = new StockMovement(MovementType.COST_RESET, 0, 0, null, l, now(), userId());
        m.setReason(r.reason().trim());
        movements.saveAndFlush(m);
        return response(m);
    }

    /** Reserves litres for an order. Always accepted: selling limits are the order service's job (D33). */
    @Transactional
    public void commit(long orderId, int litres) {
        requirePositive(litres);
        change(MovementType.COMMIT, orderId, 0, litres);
    }

    @Transactional
    public void release(long orderId, int litres) {
        requirePositive(litres);
        change(MovementType.RELEASE, orderId, 0, -litres);
    }

    /** Litres leave the tank and are no longer committed. Always accepted, even below zero (D17). */
    @Transactional
    public void deliver(long orderId, int litres) {
        requirePositive(litres);
        change(MovementType.DELIVERY, orderId, -litres, -litres);
    }

    @Transactional
    public void reverseDelivery(long orderId, int litres) {
        requirePositive(litres);
        change(MovementType.DELIVERY_REVERSAL, orderId, litres, litres);
    }

    /** Internal API guard: a zero or negative quantity would silently act as the opposite operation. */
    private static void requirePositive(int litres) {
        if (litres <= 0) {
            throw new IllegalArgumentException("litres must be positive: " + litres);
        }
    }

    private void change(MovementType type, long orderId, int onHandDelta, int committedDelta) {
        StockLevel l = levels.lockLevel();
        int newCommitted = Math.addExact(l.getCommitted(), committedDelta);
        if (newCommitted < 0) {
            throw new IllegalStateException("Committed litres cannot go below zero (" + type + ", order " + orderId + ").");
        }
        l.setOnHand(Math.addExact(l.getOnHand(), onHandDelta));
        l.setCommitted(newCommitted);
        movements.saveAndFlush(new StockMovement(type, onHandDelta, committedDelta, orderId, l, now(), userId()));
    }

    /** Newest first. An empty type set means all types; {@code from}/{@code to} are Manila dates, both inclusive. */
    @Transactional(readOnly = true)
    public PageResponse<MovementResponse> movements(Set<MovementType> types, LocalDate from, LocalDate to, int page,
            int size) {
        Set<MovementType> wanted = types == null || types.isEmpty() ? EnumSet.allOf(MovementType.class) : types;
        Instant start = from == null ? FAR_PAST : from.atStartOfDay(zone).toInstant();
        Instant end = to == null ? FAR_FUTURE : to.plusDays(1).atStartOfDay(zone).toInstant();
        int safeSize = size < 1 ? 50 : Math.min(size, MAX_PAGE_SIZE);
        PageRequest pageable = PageRequest.of(Math.max(page, 0), safeSize,
                Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id")));
        var result = movements.search(wanted, start, end, pageable);
        Map<Long, String> names = names(result.getContent());
        Map<Long, String> orderNos = orderNos(result.getContent());
        return PageResponse.of(result, m -> toResponse(m, names, orderNos));
    }

    /** Recomputes on hand and committed from the log and compares them with the level row. */
    @Transactional(readOnly = true)
    public VerifyResponse verify() {
        StockLevel l = levels.level();
        int logOnHand = Math.toIntExact(movements.sumOnHandDelta());
        int logCommitted = Math.toIntExact(movements.sumCommittedDelta());
        return new VerifyResponse(l.getOnHand(), l.getCommitted(), logOnHand, logCommitted,
                l.getOnHand() == logOnHand && l.getCommitted() == logCommitted);
    }

    private MovementResponse response(StockMovement m) {
        return toResponse(m, names(List.of(m)), orderNos(List.of(m)));
    }

    private Map<Long, String> names(List<StockMovement> rows) {
        Set<Long> ids = rows.stream().map(StockMovement::getCreatedBy).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> names = new HashMap<>();
        for (AppUser u : users.findAllById(ids)) {
            names.put(u.getId(), u.getFullName());
        }
        return names;
    }

    private Map<Long, String> orderNos(List<StockMovement> rows) {
        Set<Long> ids = rows.stream().map(StockMovement::getOrderId).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> numbers = new HashMap<>();
        for (SalesOrder o : orders.findAllById(ids)) {
            numbers.put(o.getId(), o.getOrderNo());
        }
        return numbers;
    }

    private static MovementResponse toResponse(StockMovement m, Map<Long, String> names, Map<Long, String> orderNos) {
        return new MovementResponse(m.getId(), m.getCreatedAt(), m.getType(), m.getOnHandDelta(),
                m.getCommittedDelta(), m.getOnHandAfter(), m.getCommittedAfter(), m.getOrderId(),
                m.getOrderId() == null ? null : orderNos.get(m.getOrderId()),
                m.getReference(), m.getReason(), m.getNotes(), m.getReceiptMode(), m.getPurchasePrice(),
                m.getPickupCost(), m.getLandedCost(), m.getAvgCostAfter(),
                m.getCreatedBy() == null ? null : names.get(m.getCreatedBy()));
    }

    /** PostgreSQL keeps microseconds, so "now" is cut to that to make the response match the stored row. */
    private Instant now() {
        return clock.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS);
    }

    private Long userId() {
        return currentUser.currentUserId().orElse(null);
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static ApiException invalidAdjustment(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_ADJUSTMENT", detail);
    }
}
