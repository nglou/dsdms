package com.dsdms.order.dto;

import com.dsdms.customer.PaymentTerm;
import com.dsdms.order.DeliveryStatus;
import com.dsdms.order.OrderStatus;
import com.dsdms.order.OrderType;
import com.dsdms.order.PaymentMethod;
import com.dsdms.order.PaymentStatus;
import com.dsdms.order.Stage;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Every sales_order field except review_id and old_price_litres_taken, plus names and the derived stage and balance. */
public record OrderResponse(long id, String orderNo, OrderType orderType, long customerId, String customerCode,
        String customerName, long deliveryAddressId, String deliveryAddressLabel, String deliveryAddress,
        Integer quantityLitres, LocalDate requestedDeliveryDate, PaymentTerm paymentTerm, Integer postpaidDays,
        PaymentMethod expectedPaymentMethod, boolean invoiceRequested, String invoiceNo, LocalDate invoiceDate,
        OrderStatus orderStatus, DeliveryStatus deliveryStatus, PaymentStatus paymentStatus, Stage stage,
        Long basePriceId, BigDecimal basePrice, BigDecimal priceAdjustment, BigDecimal unitPrice,
        boolean priceOverridden, String priceOverrideReason, List<String> approvalReasons,
        Instant submittedAt, Long submittedBy, String submittedByName, Instant approvedAt, Long approvedBy,
        String approvedByName, BigDecimal totalAmount, BigDecimal amountPaid, BigDecimal balance,
        LocalDate paymentDueDate, Instant confirmedAt, Long confirmedBy, String confirmedByName,
        Instant deliveredAt, Long deliveredBy, String deliveredByName, Instant cancelledAt, Long cancelledBy,
        String cancelledByName, String cancelReason, String notes, Instant createdAt, Long createdBy,
        String createdByName, Instant updatedAt, Long updatedBy, int version) {
}
