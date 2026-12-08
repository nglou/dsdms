package com.dsdms.order;

import com.dsdms.audit.AuditQueryService;
import com.dsdms.audit.AuditService;
import com.dsdms.audit.CurrentUserProvider;
import com.dsdms.common.ApiException;
import com.dsdms.common.BusinessClock;
import com.dsdms.common.Lookups;
import com.dsdms.common.NumberSequenceService;
import com.dsdms.common.PageResponse;
import com.dsdms.common.Paging;
import com.dsdms.common.Strings;
import com.dsdms.common.Versions;
import com.dsdms.customer.Customer;
import com.dsdms.customer.CustomerAddress;
import com.dsdms.customer.CustomerAddressRepository;
import com.dsdms.customer.CustomerRepository;
import com.dsdms.customer.CustomerService;
import com.dsdms.customer.PaymentTerm;
import com.dsdms.order.dto.ApproveRequest;
import com.dsdms.order.dto.ConfirmRequest;
import com.dsdms.order.dto.HistoryEntry;
import com.dsdms.order.dto.InvoiceRequest;
import com.dsdms.order.dto.OrderRequest;
import com.dsdms.order.dto.OrderResponse;
import com.dsdms.order.dto.OrderSummary;
import com.dsdms.order.dto.ReasonRequest;
import com.dsdms.order.dto.VersionRequest;
import com.dsdms.price.BasePrice;
import com.dsdms.price.PriceReview;
import com.dsdms.price.PriceReviewService;
import com.dsdms.price.PriceService;
import com.dsdms.stock.ApprovalReason;
import com.dsdms.stock.SellingLimitService;
import com.dsdms.stock.StockLevel;
import com.dsdms.stock.StockService;
import com.dsdms.user.AppUser;
import com.dsdms.user.AppUserRepository;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.function.Consumer;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Orders from entry to confirmation, cancellation and invoicing. Every change takes the order row lock first,
 * then {@code stock_level}, then the open price review, so concurrent changes cannot deadlock. An order is never
 * locked while another is held. Create and update with {@code confirm} or {@code submit} run in one transaction: a refused
 * confirmation (an {@link ApiException}, which is a RuntimeException) rolls the whole request back.
 */
@Service
public class OrderService {

    private static final String ENTITY = "SALES_ORDER";
    private static final String NUMBER_PREFIX = "SO";
    private static final LocalDate FIRST_DAY = LocalDate.of(1900, 1, 1);
    private static final LocalDate LAST_DAY = LocalDate.of(9999, 12, 31);
    private static final DateTimeFormatter NUMBER_DAY = DateTimeFormatter.ofPattern("yyMMdd");

    private final SalesOrderRepository orders;
    private final CustomerService customers;
    private final CustomerRepository customerRepository;
    private final CustomerAddressRepository addresses;
    private final PriceService prices;
    private final PriceReviewService reviews;
    private final StockService stock;
    private final SellingLimitService limits;
    private final NumberSequenceService sequences;
    private final AuditService audit;
    private final CurrentUserProvider currentUser;
    private final BusinessClock clock;
    private final AppUserRepository users;
    private final AuditQueryService auditQuery;
    private final JsonMapper jsonMapper;

    public OrderService(SalesOrderRepository orders, CustomerService customers, CustomerRepository customerRepository,
            CustomerAddressRepository addresses, PriceService prices, PriceReviewService reviews,
            StockService stock, SellingLimitService limits, NumberSequenceService sequences, AuditService audit,
            CurrentUserProvider currentUser, BusinessClock clock, AppUserRepository users,
            AuditQueryService auditQuery, JsonMapper jsonMapper) {
        this.orders = orders;
        this.customers = customers;
        this.customerRepository = customerRepository;
        this.addresses = addresses;
        this.prices = prices;
        this.reviews = reviews;
        this.stock = stock;
        this.limits = limits;
        this.sequences = sequences;
        this.audit = audit;
        this.currentUser = currentUser;
        this.clock = clock;
        this.users = users;
        this.auditQuery = auditQuery;
        this.jsonMapper = jsonMapper;
    }

    // ---- reads

    @Transactional(readOnly = true)
    public OrderResponse get(long id) {
        return response(orders.findById(id).orElseThrow(OrderService::notFound));
    }

    /**
     * Newest first. {@code stage} filters on the business stage; {@code from}/{@code to} filter the requested
     * delivery date, both inclusive; {@code q} matches the order number or the customer name.
     */
    @Transactional(readOnly = true)
    public PageResponse<OrderSummary> list(Stage stage, Long customerId, LocalDate from, LocalDate to, String q,
            int page, int size) {
        Stage.Filter f = stage == null ? Stage.Filter.NONE : stage.filter();
        Page<OrderRow> result = orders.search(customerId, f.statusIs(), f.statusIsNot(), f.deliveryIs(),
                f.deliveryIsNot(), from == null ? FIRST_DAY : from, to == null ? LAST_DAY : to, Strings.likePattern(q),
                Paging.request(page, size, Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"))));
        return PageResponse.of(result, r -> {
            SalesOrder o = r.order();
            return new OrderSummary(o.getId(), o.getOrderNo(), o.getCustomerId(), r.customerName(),
                    o.getQuantityLitres(), o.getRequestedDeliveryDate(), Stage.of(o), o.getOrderStatus(),
                    o.getDeliveryStatus(), o.getPaymentStatus(), o.getTotalAmount(), balance(o));
        });
    }

    // ---- create, edit

    @Transactional
    public OrderResponse create(OrderRequest req, boolean management) {
        checkFlags(req);
        checkTerm(req);
        Customer customer = customers.requireActive(req.customerId());
        customers.requireActiveAddress(customer.getId(), req.deliveryAddressId());
        LocalDate today = clock.today();
        int number = sequences.next(NUMBER_PREFIX, today);
        SalesOrder o = new SalesOrder("%s-%s-%04d".formatted(NUMBER_PREFIX, today.format(NUMBER_DAY), number),
                customer.getId());
        apply(o, req);
        return saveAndFinish(o, req, management, "CREATE", null);
    }

    /** Saves and audits a created or edited NEW order, then confirms or submits it if the request says so. */
    private OrderResponse saveAndFinish(SalesOrder o, OrderRequest req, boolean management, String action,
            Map<String, Object> before) {
        orders.saveAndFlush(o);
        audit.record(ENTITY, o.getId(), action, before, snapshot(o));
        if (req.confirm()) {
            confirmLocked(o, req.expectedUnitPrice(), management);
        } else if (req.submit()) {
            submitLocked(o);
        }
        return response(o);
    }

    /**
     * Edits a NEW order (the customer is fixed). With {@code confirm} or {@code submit} it then confirms or submits,
     * all or nothing. A CONFIRMED order that is not yet delivered can be corrected too (price stays locked).
     */
    @Transactional
    public OrderResponse update(long id, OrderRequest req, boolean management) {
        checkFlags(req);
        checkTerm(req);
        SalesOrder o = lock(id);
        if (o.getOrderStatus() == OrderStatus.CONFIRMED) {
            return updateConfirmed(o, req, management);
        }
        requireStatus(o, OrderStatus.NEW);
        checkVersion(req.version(), o);
        requireSameCustomer(o, req);
        customers.requireActiveAddress(o.getCustomerId(), req.deliveryAddressId());
        Map<String, Object> before = snapshot(o);
        apply(o, req);
        return saveAndFinish(o, req, management, "UPDATE", before);
    }

    /**
     * Corrects a CONFIRMED, undelivered order (row locked). Customer and price are fixed. A changed quantity moves
     * stock by the difference: raising it is held to the selling limits unless Management does it; lowering it
     * releases litres and gives old-price litres back. An unchanged quantity touches neither stock nor review.
     */
    private OrderResponse updateConfirmed(SalesOrder o, OrderRequest req, boolean management) {
        if (o.getDeliveryStatus() == DeliveryStatus.DELIVERED) {
            throw invalidState("A delivered order can no longer be edited.");
        }
        checkVersion(req.version(), o);
        requireSameCustomer(o, req);
        if (req.confirm() || req.submit()) {
            throw ApiException.validation("This order is already confirmed.");
        }
        customers.requireActiveAddress(o.getCustomerId(), req.deliveryAddressId());
        int diff = req.quantityLitres() - o.getQuantityLitres();
        Map<String, Object> before = snapshot(o);
        if (diff > 0) {
            raiseQuantity(o, diff, management);
        } else if (diff < 0) {
            lowerQuantity(o, -diff);
        }
        apply(o, req);
        o.setTotalAmount(o.getUnitPrice().multiply(BigDecimal.valueOf(o.getQuantityLitres()))
                .setScale(2, RoundingMode.HALF_UP));
        o.setPaymentDueDate(o.getPaymentTerm() == PaymentTerm.PREPAID ? o.getRequestedDeliveryDate() : null);
        orders.saveAndFlush(o);
        audit.record(ENTITY, o.getId(), "UPDATE", before, snapshot(o));
        return response(o);
    }

    private void raiseQuantity(SalesOrder o, int diff, boolean management) {
        StockLevel level = stock.lockLevel();
        Optional<PriceReview> open = reviews.lockOpen();
        if (!management) {
            Set<ApprovalReason> reasons = limits.check(diff, level, open);
            if (!reasons.isEmpty()) {
                throw approvalRequired("Ask Management to make this change.", reasons);
            }
        }
        stock.commit(o.getId(), diff);
        if (open.isPresent()) {
            PriceReview review = open.get();
            if (!review.getId().equals(o.getReviewId())) {
                o.setReviewId(review.getId());
                o.setOldPriceLitresTaken(0);
            }
            o.setOldPriceLitresTaken(o.getOldPriceLitresTaken() + reviews.take(review, diff, !management));
        }
    }

    private void lowerQuantity(SalesOrder o, int diff) {
        stock.release(o.getId(), diff);
        int back = Math.min(diff, o.getOldPriceLitresTaken());
        if (back > 0) {
            reviews.giveBack(o.getReviewId(), back);
            o.setOldPriceLitresTaken(o.getOldPriceLitresTaken() - back);
        }
    }

    // ---- confirm, cancel, invoice

    @Transactional
    public OrderResponse confirm(long id, ConfirmRequest req, boolean management) {
        SalesOrder o = lockInStatus(id, req.version(), OrderStatus.NEW);
        requireExpectedPrice(req.expectedUnitPrice());
        confirmLocked(o, req.expectedUnitPrice(), management);
        return response(o);
    }

    @Transactional
    public OrderResponse cancel(long id, ReasonRequest req) {
        SalesOrder o = lockChecked(id, req.version(), order -> {
            boolean cancellable = switch (order.getOrderStatus()) {
                case NEW, AWAITING_APPROVAL -> true;
                case CONFIRMED -> order.getDeliveryStatus() != DeliveryStatus.DELIVERED;
                case CANCELLED, COMPLETED -> false;
            };
            if (!cancellable) {
                throw invalidState("This order can no longer be cancelled.");
            }
        });
        Map<String, Object> before = snapshot(o);
        if (o.getOrderStatus() == OrderStatus.CONFIRMED) {
            // stock_level is locked inside release(), then the review inside giveBack(): the agreed lock order.
            stock.release(o.getId(), o.getQuantityLitres());
            reviews.giveBack(o.getReviewId(), o.getOldPriceLitresTaken());
        }
        if (o.getOrderStatus() == OrderStatus.AWAITING_APPROVAL) {
            o.setSubmittedAt(null);
            o.setSubmittedBy(null);
        }
        o.setOrderStatus(OrderStatus.CANCELLED);
        o.setCancelledAt(clock.nowMicros());
        o.setCancelledBy(currentUser.currentUserIdOrNull());
        o.setCancelReason(req.reason().trim());
        orders.saveAndFlush(o);
        audit.record(ENTITY, o.getId(), "CANCEL", before, snapshot(o));
        return response(o);
    }

    @Transactional
    public OrderResponse setInvoice(long id, InvoiceRequest req) {
        SalesOrder o = lockChecked(id, req.version(), order -> {
            if (order.getOrderStatus() == OrderStatus.CANCELLED) {
                throw invalidState("A cancelled order cannot be invoiced.");
            }
        });
        Map<String, Object> before = snapshot(o);
        o.setInvoiceNo(req.invoiceNo().trim());
        o.setInvoiceDate(req.invoiceDate());
        orders.saveAndFlush(o);
        audit.record(ENTITY, o.getId(), "INVOICE", before, snapshot(o));
        return response(o);
    }

    // ---- delivery, history

    @Transactional
    public OrderResponse markDelivered(long id, VersionRequest req) {
        SalesOrder o = lockChecked(id, req.version(), order -> {
            requireStatus(order, OrderStatus.CONFIRMED);
            if (order.getDeliveryStatus() == DeliveryStatus.DELIVERED) {
                throw invalidState("This order is already delivered.");
            }
        });
        Map<String, Object> before = snapshot(o);
        stock.deliver(o.getId(), o.getQuantityLitres());
        o.setDeliveryStatus(DeliveryStatus.DELIVERED);
        o.setDeliveredAt(clock.nowMicros());
        o.setDeliveredBy(currentUser.currentUserIdOrNull());
        LocalDate today = clock.today();
        switch (o.getPaymentTerm()) {
            case COD -> o.setPaymentDueDate(today);
            case POSTPAID -> o.setPaymentDueDate(today.plusDays(o.getPostpaidDays()));
            case PREPAID -> { }
        }
        orders.saveAndFlush(o);
        audit.record(ENTITY, o.getId(), "DELIVER", before, snapshot(o));
        return response(o);
    }

    /** Management corrects a wrong "delivered": stock goes back and the due date is forgotten. */
    @Transactional
    public OrderResponse undoDelivered(long id, ReasonRequest req) {
        SalesOrder o = lockChecked(id, req.version(), order -> {
            if (order.getOrderStatus() != OrderStatus.CONFIRMED
                    || order.getDeliveryStatus() != DeliveryStatus.DELIVERED) {
                throw invalidState("Only a delivered order can be set back to not delivered.");
            }
        });
        Map<String, Object> before = snapshot(o);
        stock.reverseDelivery(o.getId(), o.getQuantityLitres());
        // M1 has no scheduling; M2 sets SCHEDULED instead when the order still has a schedule.
        o.setDeliveryStatus(DeliveryStatus.UNSCHEDULED);
        o.setDeliveredAt(null);
        o.setDeliveredBy(null);
        if (o.getPaymentTerm() != PaymentTerm.PREPAID) {
            o.setPaymentDueDate(null);
        }
        orders.saveAndFlush(o);
        Map<String, Object> after = snapshot(o);
        after.put("reason", req.reason().trim());
        audit.record(ENTITY, o.getId(), "UNDO_DELIVERY", before, after);
        return response(o);
    }

    @Transactional(readOnly = true)
    public List<HistoryEntry> history(long id) {
        if (!orders.existsById(id)) {
            throw notFound();
        }
        return auditQuery.forEntity(ENTITY, id).stream().map(e -> new HistoryEntry(e.changedAt(), e.action(),
                e.changedByName(), toMap(e.before()), toMap(e.after()))).toList();
    }

    private Map<String, Object> toMap(JsonNode node) {
        return node == null ? null : jsonMapper.convertValue(node, new TypeReference<Map<String, Object>>() { });
    }

    // ---- approval

    @Transactional
    public OrderResponse submit(long id, VersionRequest req) {
        SalesOrder o = lockInStatus(id, req.version(), OrderStatus.NEW);
        submitLocked(o);
        return response(o);
    }

    @Transactional
    public OrderResponse approve(long id, ApproveRequest req) {
        SalesOrder o = lockChecked(id, req.version(), order -> {
            if (order.getOrderStatus() != OrderStatus.NEW && order.getOrderStatus() != OrderStatus.AWAITING_APPROVAL) {
                throw invalidState("The order is " + order.getOrderStatus() + ", so it cannot be approved.");
            }
        });
        BigDecimal ownPrice = req.unitPrice();
        String reason = req.reason() == null ? "" : req.reason().trim();
        if (ownPrice != null && reason.isEmpty()) {
            throw ApiException.validation("reason is required when approving at your own unit price.");
        }
        if (ownPrice == null && req.expectedUnitPrice() == null) {
            throw ApiException.validation("Give either unitPrice (with a reason) or expectedUnitPrice.");
        }
        commitLocked(o, ownPrice == null ? req.expectedUnitPrice() : null, ownPrice, reason, true, true);
        return response(o);
    }

    @Transactional
    public OrderResponse returnToSales(long id, ReasonRequest req) {
        SalesOrder o = lockInStatus(id, req.version(), OrderStatus.AWAITING_APPROVAL);
        reopen(o, "RETURN", req.reason().trim());
        return response(o);
    }

    @Transactional
    public OrderResponse withdraw(long id, VersionRequest req) {
        SalesOrder o = lockInStatus(id, req.version(), OrderStatus.AWAITING_APPROVAL);
        reopen(o, "WITHDRAW", null);
        return response(o);
    }

    /** AWAITING_APPROVAL back to NEW, forgetting the submission. */
    private void reopen(SalesOrder o, String action, String reason) {
        Map<String, Object> before = snapshot(o);
        o.setOrderStatus(OrderStatus.NEW);
        o.setApprovalReasons(null);
        o.setSubmittedAt(null);
        o.setSubmittedBy(null);
        orders.saveAndFlush(o);
        Map<String, Object> after = snapshot(o);
        if (reason != null) {
            after.put("reason", reason);
        }
        audit.record(ENTITY, o.getId(), action, before, after);
    }

    /**
     * Sends a NEW order (row already locked, or just inserted) to Management. Locks the stock level, then the open
     * review, only to work out why approval is needed; no stock and no price is taken.
     */
    private void submitLocked(SalesOrder o) {
        customers.requireActive(o.getCustomerId());
        prices.requireCurrent();
        int litres = o.getQuantityLitres();
        StockLevel level = stock.lockLevel();
        Optional<PriceReview> open = reviews.lockOpen();
        Set<ApprovalReason> reasons = limits.check(litres, level, open);
        if (reasons.isEmpty()) {
            throw new ApiException(HttpStatus.CONFLICT, "APPROVAL_NOT_NEEDED", "This order can be confirmed now.");
        }
        Map<String, Object> before = snapshot(o);
        o.setApprovalReasons(reasons.stream().map(ApprovalReason::name).toArray(String[]::new));
        o.setOrderStatus(OrderStatus.AWAITING_APPROVAL);
        o.setSubmittedAt(clock.nowMicros());
        o.setSubmittedBy(currentUser.currentUserIdOrNull());
        orders.saveAndFlush(o);
        Map<String, Object> after = snapshot(o);
        after.put("approvalReasons", List.of(o.getApprovalReasons()));
        audit.record(ENTITY, o.getId(), "SUBMIT", before, after);
    }

    /** Confirm at the quoted price; Sales is held to the selling limits, Management is not. */
    private void confirmLocked(SalesOrder o, BigDecimal expectedUnitPrice, boolean management) {
        commitLocked(o, expectedUnitPrice, null, null, management, false);
    }

    /**
     * The one path that turns an order (row already locked or just inserted) into a CONFIRMED one: price it, take
     * the stock level, then the open price review, check the limits unless {@code management}, commit, take and
     * snapshot. Nothing is changed unless every check passes. {@code expectedUnitPrice} is the quote to check; it
     * is null when Management brings {@code ownPrice} (base price and adjustment are still snapshotted).
     * {@code approve} also records the approval; any submission is cleared because the order is no longer waiting.
     */
    private void commitLocked(SalesOrder o, BigDecimal expectedUnitPrice, BigDecimal ownPrice, String overrideReason,
            boolean management, boolean approve) {
        Customer customer = customers.requireActive(o.getCustomerId());
        int litres = o.getQuantityLitres();
        StockLevel level = stock.lockLevel();
        Optional<PriceReview> open = reviews.lockOpen();
        // The price in force is read only now, under the review lock: a price change effective now closes the review
        // under that same lock, so a confirm cannot price from before it and then find the review gone.
        BasePrice price = prices.requireCurrent();
        BigDecimal adjustment = customer.getPriceAdjustment().setScale(4, RoundingMode.HALF_UP);
        BigDecimal basePrice = price.getBasePrice().setScale(4, RoundingMode.HALF_UP);
        BigDecimal quoted = basePrice.add(adjustment);
        if (expectedUnitPrice != null && quoted.compareTo(expectedUnitPrice) != 0) {
            throw new ApiException(HttpStatus.CONFLICT, "PRICE_CHANGED", "The price is now %s per litre (was %s). "
                    .formatted(money4(quoted), money4(expectedUnitPrice)) + "Check and confirm again.");
        }
        BigDecimal unitPrice = ownPrice == null ? quoted : ownPrice.setScale(4, RoundingMode.HALF_UP);
        if (unitPrice.signum() <= 0) {
            throw ApiException.validation("The unit price would be " + money4(unitPrice)
                    + " per litre; it must be above zero. "
                    + "Check the base price and the customer's price adjustment.");
        }
        if (!management) {
            Set<ApprovalReason> reasons = limits.check(litres, level, open);
            if (!reasons.isEmpty()) {
                throw approvalRequired(reasons, litres, level, open);
            }
        }

        Map<String, Object> before = snapshot(o);
        stock.commit(o.getId(), litres);
        if (open.isPresent()) {
            int taken = reviews.take(open.get(), litres, !management);
            o.setReviewId(open.get().getId());
            o.setOldPriceLitresTaken(taken);
        }
        o.setBasePriceId(price.getId());
        o.setBasePrice(basePrice);
        o.setPriceAdjustment(adjustment);
        o.setUnitPrice(unitPrice);
        o.setPriceOverridden(ownPrice != null);
        o.setPriceOverrideReason(ownPrice == null ? null : overrideReason);
        o.setTotalAmount(unitPrice.multiply(BigDecimal.valueOf(litres)).setScale(2, RoundingMode.HALF_UP));
        o.setDeliveryStatus(DeliveryStatus.UNSCHEDULED);
        o.setOrderStatus(OrderStatus.CONFIRMED);
        Instant now = clock.nowMicros();
        o.setConfirmedAt(now);
        o.setConfirmedBy(currentUser.currentUserIdOrNull());
        // The CHECK allows submitted_at only while AWAITING_APPROVAL; the SUBMIT audit row keeps who and when.
        o.setSubmittedAt(null);
        o.setSubmittedBy(null);
        if (approve) {
            o.setApprovedAt(now);
            o.setApprovedBy(currentUser.currentUserIdOrNull());
        }
        if (o.getPaymentTerm() == PaymentTerm.PREPAID) {
            o.setPaymentDueDate(o.getRequestedDeliveryDate());
        }
        orders.saveAndFlush(o);
        audit.record(ENTITY, o.getId(), approve ? "APPROVE" : "CONFIRM", before, snapshot(o));
    }

    /** The reasons in words, never with a cost figure (Sales sees this message). */
    private static ApiException approvalRequired(Set<ApprovalReason> reasons, int litres, StockLevel level,
            Optional<PriceReview> open) {
        List<String> sentences = new ArrayList<>();
        if (reasons.contains(ApprovalReason.OVERSELL)) {
            long beyond = (long) level.getCommitted() + litres - level.getOnHand();
            sentences.add("Needs Management approval: " + litresText(beyond) + " beyond stock.");
        }
        if (reasons.contains(ApprovalReason.PRICE_REVIEW)) {
            sentences.add("Needs Management approval: fuel was received and the new price is not set yet ("
                    + litresText(open.map(PriceReview::getOldPriceLitresRemaining).orElse(0))
                    + " left at the current price).");
        }
        return approvalRequired(String.join(" ", sentences), reasons);
    }

    private static ApiException approvalRequired(String message, Set<ApprovalReason> reasons) {
        return new ApiException(HttpStatus.CONFLICT, "APPROVAL_REQUIRED", message,
                Map.of("reasons", reasons.stream().map(ApprovalReason::name).toList()));
    }

    // ---- helpers

    private SalesOrder lock(long id) {
        return orders.findForUpdate(id).orElseThrow(OrderService::notFound);
    }

    private static void requireStatus(SalesOrder o, OrderStatus expected) {
        if (o.getOrderStatus() != expected) {
            throw invalidState("The order is " + o.getOrderStatus() + ", not " + expected + ".");
        }
    }

    private static void checkVersion(Integer requested, SalesOrder o) {
        Versions.check(requested, o.getVersion(), "order");
    }

    /**
     * Takes the order row lock, then runs the transition's state check, then the version check, in that order:
     * a wrong state is reported before a stale version.
     */
    private SalesOrder lockChecked(long id, Integer version, Consumer<SalesOrder> stateCheck) {
        SalesOrder o = lock(id);
        stateCheck.accept(o);
        checkVersion(version, o);
        return o;
    }

    private SalesOrder lockInStatus(long id, Integer version, OrderStatus expected) {
        return lockChecked(id, version, o -> requireStatus(o, expected));
    }

    /** Request-level rules that need no database. */
    private static void checkFlags(OrderRequest req) {
        if (req.confirm() && req.submit()) {
            throw ApiException.validation("Choose either confirm or submit, not both.");
        }
        if (req.confirm()) {
            requireExpectedPrice(req.expectedUnitPrice());
        }
    }

    private static void requireExpectedPrice(BigDecimal expectedUnitPrice) {
        if (expectedUnitPrice == null) {
            throw ApiException.validation("expectedUnitPrice is required to confirm.");
        }
    }

    private static void requireSameCustomer(SalesOrder o, OrderRequest req) {
        if (!o.getCustomerId().equals(req.customerId())) {
            throw ApiException.validation(
                    "The customer of an order cannot be changed. Cancel the order and enter a new one.");
        }
    }

    private static void checkTerm(OrderRequest req) {
        boolean postpaid = req.paymentTerm() == PaymentTerm.POSTPAID;
        if (postpaid != (req.postpaidDays() != null)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "POSTPAID_DAYS_REQUIRED",
                    "Postpaid orders need payment days (1 to 365); other terms must not have them.");
        }
        if (postpaid && (req.postpaidDays() < 1 || req.postpaidDays() > 365)) {
            throw ApiException.validation("Postpaid days must be between 1 and 365.");
        }
    }

    private static void apply(SalesOrder o, OrderRequest req) {
        o.setDeliveryAddressId(req.deliveryAddressId());
        o.setQuantityLitres(req.quantityLitres());
        o.setRequestedDeliveryDate(req.requestedDeliveryDate());
        o.setPaymentTerm(req.paymentTerm());
        o.setPostpaidDays(req.postpaidDays());
        o.setExpectedPaymentMethod(req.expectedPaymentMethod());
        o.setInvoiceRequested(req.invoiceRequested());
        o.setNotes(Strings.blankToNull(req.notes()));
    }

    private OrderResponse response(SalesOrder o) {
        Customer c = customerRepository.findById(o.getCustomerId()).orElseThrow();
        CustomerAddress a = addresses.findById(o.getDeliveryAddressId()).orElseThrow();
        Set<Long> ids = Stream.of(o.getSubmittedBy(), o.getApprovedBy(), o.getConfirmedBy(), o.getDeliveredBy(),
                o.getCancelledBy(), o.getCreatedBy()).filter(Objects::nonNull).collect(Collectors.toSet());
        Map<Long, String> names = Lookups.names(users.findAllById(ids), AppUser::getId, AppUser::getFullName);
        List<String> reasons = o.getApprovalReasons() == null ? null : List.of(o.getApprovalReasons());
        return new OrderResponse(o.getId(), o.getOrderNo(), o.getOrderType(), o.getCustomerId(), c.getCode(),
                c.getName(), a.getId(), a.getLabel(), a.getAddress(), o.getQuantityLitres(),
                o.getRequestedDeliveryDate(), o.getPaymentTerm(), o.getPostpaidDays(), o.getExpectedPaymentMethod(),
                o.isInvoiceRequested(), o.getInvoiceNo(), o.getInvoiceDate(), o.getOrderStatus(),
                o.getDeliveryStatus(), o.getPaymentStatus(), Stage.of(o), o.getBasePriceId(), o.getBasePrice(),
                o.getPriceAdjustment(), o.getUnitPrice(), o.isPriceOverridden(), o.getPriceOverrideReason(), reasons,
                o.getSubmittedAt(), o.getSubmittedBy(), name(names, o.getSubmittedBy()), o.getApprovedAt(),
                o.getApprovedBy(), name(names, o.getApprovedBy()), o.getTotalAmount(), o.getAmountPaid(), balance(o),
                o.getPaymentDueDate(), o.getConfirmedAt(), o.getConfirmedBy(), name(names, o.getConfirmedBy()),
                o.getDeliveredAt(), o.getDeliveredBy(), name(names, o.getDeliveredBy()), o.getCancelledAt(),
                o.getCancelledBy(), name(names, o.getCancelledBy()), o.getCancelReason(), o.getNotes(),
                o.getCreatedAt(), o.getCreatedBy(), name(names, o.getCreatedBy()), o.getUpdatedAt(),
                o.getUpdatedBy(), o.getVersion());
    }

    private static String name(Map<Long, String> names, Long id) {
        return id == null ? null : names.get(id);
    }

    private static BigDecimal balance(SalesOrder o) {
        return o.getTotalAmount() == null ? null : o.getTotalAmount().subtract(o.getAmountPaid());
    }

    private static Map<String, Object> snapshot(SalesOrder o) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("orderNo", o.getOrderNo());
        m.put("customerId", o.getCustomerId());
        m.put("deliveryAddressId", o.getDeliveryAddressId());
        m.put("quantityLitres", o.getQuantityLitres());
        m.put("requestedDeliveryDate", Objects.toString(o.getRequestedDeliveryDate(), null));
        m.put("paymentTerm", o.getPaymentTerm());
        m.put("postpaidDays", o.getPostpaidDays());
        m.put("expectedPaymentMethod", o.getExpectedPaymentMethod());
        m.put("invoiceRequested", o.isInvoiceRequested());
        m.put("invoiceNo", o.getInvoiceNo());
        m.put("invoiceDate", Objects.toString(o.getInvoiceDate(), null));
        m.put("notes", o.getNotes());
        m.put("orderStatus", o.getOrderStatus());
        m.put("deliveryStatus", o.getDeliveryStatus());
        m.put("basePrice", o.getBasePrice());
        m.put("priceAdjustment", o.getPriceAdjustment());
        m.put("unitPrice", o.getUnitPrice());
        m.put("priceOverridden", o.isPriceOverridden());
        m.put("priceOverrideReason", o.getPriceOverrideReason());
        m.put("totalAmount", o.getTotalAmount());
        m.put("paymentDueDate", Objects.toString(o.getPaymentDueDate(), null));
        m.put("cancelReason", o.getCancelReason());
        return m;
    }

    private static String litresText(long litres) {
        return NumberFormat.getIntegerInstance(Locale.US).format(litres) + " L";
    }

    private static String money4(BigDecimal v) {
        return v.setScale(4, RoundingMode.HALF_UP).toPlainString();
    }

    private static ApiException notFound() {
        return new ApiException(HttpStatus.NOT_FOUND, "ORDER_NOT_FOUND", "Order not found.");
    }

    private static ApiException invalidState(String detail) {
        return new ApiException(HttpStatus.CONFLICT, "INVALID_ORDER_STATE", detail);
    }
}
