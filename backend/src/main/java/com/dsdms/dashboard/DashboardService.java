package com.dsdms.dashboard;

import com.dsdms.audit.CurrentUserProvider;
import com.dsdms.common.AppProperties;
import com.dsdms.common.BusinessClock;
import com.dsdms.dashboard.dto.DashboardResponse;
import com.dsdms.dashboard.dto.DashboardResponse.Alerts;
import com.dsdms.dashboard.dto.DashboardResponse.OrdersToday;
import com.dsdms.dashboard.dto.DashboardResponse.PriceTile;
import com.dsdms.order.DeliveryStatus;
import com.dsdms.order.OrderStatus;
import com.dsdms.order.SalesOrderRepository;
import com.dsdms.price.BasePrice;
import com.dsdms.price.PriceReviewService;
import com.dsdms.price.PriceService;
import com.dsdms.price.dto.PriceResponse;
import com.dsdms.price.dto.PriceReviewResponse;
import com.dsdms.stock.CostVisibility;
import com.dsdms.stock.MovementType;
import com.dsdms.stock.StockMovementRepository;
import com.dsdms.stock.StockService;
import com.dsdms.stock.dto.StockResponse;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/** Builds the M1 dashboard for one caller; tiles the caller's roles do not allow stay null. */
@Service
public class DashboardService {

    private final PriceService prices;
    private final PriceReviewService reviews;
    private final StockService stock;
    private final SalesOrderRepository orders;
    private final StockMovementRepository movements;
    private final CurrentUserProvider currentUser;
    private final BusinessClock clock;
    private final ZoneId zone;

    public DashboardService(PriceService prices, PriceReviewService reviews, StockService stock,
            SalesOrderRepository orders, StockMovementRepository movements, CurrentUserProvider currentUser,
            BusinessClock clock, AppProperties props) {
        this.prices = prices;
        this.reviews = reviews;
        this.stock = stock;
        this.orders = orders;
        this.movements = movements;
        this.currentUser = currentUser;
        this.clock = clock;
        this.zone = props.timezone();
    }

    @Transactional(readOnly = true)
    public DashboardResponse build(Authentication auth) {
        boolean management = has(auth, "ROLE_MANAGEMENT");
        boolean sales = has(auth, "ROLE_SALES");
        boolean inventory = has(auth, "ROLE_INVENTORY");
        LocalDate today = clock.today();

        StockResponse fullStock = stock.current();
        PriceTile price = priceTile(fullStock.avgCost(), management);
        Optional<PriceReviewResponse> review = management ? reviews.current() : Optional.empty();
        Long awaiting = management ? orders.countByOrderStatus(OrderStatus.AWAITING_APPROVAL) : null;
        OrdersToday ordersToday = sales || management ? ordersToday(today) : null;
        Integer myOpen = sales ? myOpen() : null;
        Alerts alerts = inventory || management
                ? new Alerts(adjustmentsToday(today), fullStock.recountNeeded(), fullStock.oversold()) : null;
        return new DashboardResponse(today, price, CostVisibility.forCaller(fullStock, auth), review.orElse(null),
                awaiting, ordersToday, myOpen, alerts);
    }

    private PriceTile priceTile(BigDecimal avgCost, boolean management) {
        Optional<BasePrice> current = prices.current();
        List<PriceResponse> scheduled = prices.scheduled();
        PriceResponse next = scheduled.isEmpty() ? null : scheduled.getFirst();
        BigDecimal cur = current.map(BasePrice::getBasePrice).orElse(null);
        BigDecimal margin = cur == null || avgCost == null ? null : cur.subtract(avgCost).setScale(4);
        return new PriceTile(cur, current.map(BasePrice::getEffectiveFrom).orElse(null),
                next == null ? null : next.basePrice(), next == null ? null : next.effectiveFrom(),
                management ? avgCost : null, management ? margin : null);
    }

    private OrdersToday ordersToday(LocalDate today) {
        Instant from = today.atStartOfDay(zone).toInstant();
        Instant to = today.plusDays(1).atStartOfDay(zone).toInstant();
        long fresh = 0;
        long awaiting = 0;
        long confirmed = 0;
        long delivered = 0;
        long cancelled = 0;
        for (Object[] row : orders.countCreatedBetween(from, to)) {
            OrderStatus status = (OrderStatus) row[0];
            long n = ((Number) row[2]).longValue();
            switch (status) {
                case NEW -> fresh += n;
                case AWAITING_APPROVAL -> awaiting += n;
                case CANCELLED -> cancelled += n;
                case COMPLETED -> delivered += n;
                case CONFIRMED -> {
                    if (row[1] == DeliveryStatus.DELIVERED) {
                        delivered += n;
                    } else {
                        confirmed += n;
                    }
                }
            }
        }
        return new OrdersToday(fresh, awaiting, confirmed, delivered, cancelled);
    }

    private int myOpen() {
        Long me = currentUser.currentUserId().orElse(null);
        if (me == null) {
            return 0;
        }
        return (int) orders.countByCreatedByAndOrderStatusIn(me,
                Set.of(OrderStatus.NEW, OrderStatus.AWAITING_APPROVAL));
    }

    private long adjustmentsToday(LocalDate today) {
        return movements.countByTypeAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(MovementType.ADJUSTMENT,
                today.atStartOfDay(zone).toInstant(), today.plusDays(1).atStartOfDay(zone).toInstant());
    }

    private static boolean has(Authentication a, String role) {
        return a != null && a.getAuthorities().stream().anyMatch(g -> role.equals(g.getAuthority()));
    }
}
