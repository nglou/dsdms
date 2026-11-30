package com.dsdms.price;

import com.dsdms.audit.AuditService;
import com.dsdms.common.ApiException;
import com.dsdms.common.AppProperties;
import com.dsdms.common.BusinessClock;
import com.dsdms.price.dto.PriceChangeRequest;
import com.dsdms.price.dto.PriceResponse;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** The base price timeline (D34, D36): changes in force from a date and time, no back-dating. */
@Service
public class PriceService {

    static final int MAX_RANGE_DAYS = 92;
    private static final String ENTITY = "BASE_PRICE";

    private final BasePriceRepository prices;
    private final AppUserRepository users;
    private final BusinessClock clock;
    private final ZoneId zone;
    private final AuditService audit;
    private final PriceReviewService reviews;

    public PriceService(BasePriceRepository prices, AppUserRepository users, BusinessClock clock,
            AppProperties props, AuditService audit, PriceReviewService reviews) {
        this.prices = prices;
        this.users = users;
        this.clock = clock;
        this.zone = props.timezone();
        this.audit = audit;
        this.reviews = reviews;
    }

    @Transactional(readOnly = true)
    public Optional<BasePrice> current() {
        return prices.findFirstByEffectiveFromLessThanEqualOrderByEffectiveFromDesc(now());
    }

    @Transactional(readOnly = true)
    public BasePrice requireCurrent() {
        return current().orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "NO_BASE_PRICE",
                "No base price has been set yet."));
    }

    @Transactional(readOnly = true)
    public Optional<PriceResponse> currentResponse() {
        Instant now = now();
        return prices.findFirstByEffectiveFromLessThanEqualOrderByEffectiveFromDesc(now)
                .map(p -> responses(List.of(p), now).getFirst());
    }

    @Transactional(readOnly = true)
    public List<PriceResponse> scheduled() {
        Instant now = now();
        return responses(prices.findByEffectiveFromGreaterThanOrderByEffectiveFromAsc(now), now);
    }

    /** Changes that start on the Manila dates {@code from..to}, plus the one already in force at the start of {@code from}. */
    @Transactional(readOnly = true)
    public List<PriceResponse> list(LocalDate from, LocalDate to) {
        if (from.isAfter(to)) {
            throw validation("'from' must not be after 'to'.");
        }
        if (ChronoUnit.DAYS.between(from, to) + 1 > MAX_RANGE_DAYS) {
            throw validation("The date range can be at most " + MAX_RANGE_DAYS + " days.");
        }
        Instant start = from.atStartOfDay(zone).toInstant();
        Instant end = to.plusDays(1).atStartOfDay(zone).toInstant();
        List<BasePrice> rows = new ArrayList<>();
        prices.findFirstByEffectiveFromLessThanEqualOrderByEffectiveFromDesc(start).ifPresent(rows::add);
        for (BasePrice p : prices
                .findByEffectiveFromGreaterThanEqualAndEffectiveFromLessThanOrderByEffectiveFromAsc(start, end)) {
            if (rows.isEmpty() || !rows.getLast().getId().equals(p.getId())) {
                rows.add(p);
            }
        }
        return responses(rows, now());
    }

    @Transactional
    public PriceResponse create(PriceChangeRequest req) {
        Instant now = now();
        Instant effectiveFrom = now;
        if (req.effectiveFrom() != null) {
            effectiveFrom = req.effectiveFrom().truncatedTo(ChronoUnit.MICROS);
            if (!effectiveFrom.isAfter(now)) {
                throw inPast();
            }
        }
        if (prices.existsByEffectiveFrom(effectiveFrom)) {
            throw timeTaken();
        }
        BasePrice price = new BasePrice(effectiveFrom, req.basePrice().setScale(4), blankToNull(req.notes()));
        saveAndFlush(price);
        audit.record(ENTITY, price.getId(), "CREATE", null, snapshot(price));
        if (effectiveFrom.equals(now)) {
            reviews.closeIfOpen(CloseAction.PRICE_SET);
        }
        return responses(List.of(price), now).getFirst();
    }

    @Transactional
    public PriceResponse update(long id, PriceChangeRequest req) {
        Instant now = now();
        BasePrice price = findScheduled(id, now);
        if (req.version() == null) {
            throw validation("version is required.");
        }
        if (price.getVersion() != req.version()) {
            throw staleVersion();
        }
        if (req.effectiveFrom() == null) {
            throw inPast();
        }
        Instant effectiveFrom = req.effectiveFrom().truncatedTo(ChronoUnit.MICROS);
        if (!effectiveFrom.isAfter(now)) {
            throw inPast();
        }
        if (prices.existsByEffectiveFromAndIdNot(effectiveFrom, id)) {
            throw timeTaken();
        }
        Map<String, Object> before = snapshot(price);
        price.setEffectiveFrom(effectiveFrom);
        price.setBasePrice(req.basePrice().setScale(4));
        price.setNotes(blankToNull(req.notes()));
        saveAndFlush(price);
        audit.record(ENTITY, price.getId(), "UPDATE", before, snapshot(price));
        return responses(List.of(price), now).getFirst();
    }

    @Transactional
    public void delete(long id, int version) {
        BasePrice price = findScheduled(id, now());
        if (price.getVersion() != version) {
            throw staleVersion();
        }
        Map<String, Object> before = snapshot(price);
        prices.delete(price);
        prices.flush();
        audit.record(ENTITY, id, "DELETE", before, null);
    }

    private BasePrice findScheduled(long id, Instant now) {
        BasePrice price = prices.findById(id).orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, "PRICE_NOT_FOUND", "Price change not found."));
        if (!price.getEffectiveFrom().isAfter(now)) {
            throw new ApiException(HttpStatus.CONFLICT, "PRICE_ALREADY_EFFECTIVE",
                    "This price change is already in force and can no longer be edited or deleted.");
        }
        return price;
    }

    /** Flushes inside the transaction so a unique-index race on effective_from surfaces here as a 409. */
    private void saveAndFlush(BasePrice price) {
        try {
            prices.saveAndFlush(price);
        } catch (DataIntegrityViolationException e) {
            String message = e.getMostSpecificCause().getMessage();
            if (message != null && message.contains("base_price_effective_from_key")) {
                throw timeTaken();
            }
            throw e;
        }
    }

    /** PostgreSQL keeps microseconds, so "now" is cut to that to make the response match the stored row. */
    private Instant now() {
        return clock.now().truncatedTo(ChronoUnit.MICROS);
    }

    private List<PriceResponse> responses(List<BasePrice> rows, Instant now) {
        Long currentId = prices.findFirstByEffectiveFromLessThanEqualOrderByEffectiveFromDesc(now)
                .map(BasePrice::getId).orElse(null);
        Set<Long> userIds = rows.stream().map(BasePrice::getCreatedBy).filter(Objects::nonNull)
                .collect(Collectors.toSet());
        Map<Long, String> names = new HashMap<>();
        for (AppUser u : users.findAllById(userIds)) {
            names.put(u.getId(), u.getFullName());
        }
        return rows.stream().map(p -> new PriceResponse(p.getId(), p.getEffectiveFrom(), p.getBasePrice(),
                p.getNotes(), p.getId().equals(currentId), p.getEffectiveFrom().isAfter(now), p.getCreatedAt(),
                p.getCreatedBy() == null ? null : names.get(p.getCreatedBy()), p.getVersion())).toList();
    }

    private static Map<String, Object> snapshot(BasePrice p) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("effectiveFrom", p.getEffectiveFrom().toString());
        m.put("basePrice", p.getBasePrice());
        m.put("notes", p.getNotes());
        return m;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static ApiException validation(String detail) {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", detail);
    }

    private static ApiException inPast() {
        return new ApiException(HttpStatus.BAD_REQUEST, "PRICE_IN_PAST",
                "A price change must take effect in the future. To correct a price, add a change effective now.");
    }

    private static ApiException timeTaken() {
        return new ApiException(HttpStatus.CONFLICT, "PRICE_TIME_TAKEN",
                "Another price change already takes effect at that date and time.");
    }

    private static ApiException staleVersion() {
        return new ApiException(HttpStatus.CONFLICT, "STALE_VERSION",
                "This price change was changed by someone else. Reload and try again.");
    }
}
