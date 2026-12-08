package com.dsdms.order.dto;

import com.dsdms.order.DeliveryStatus;
import com.dsdms.order.OrderStatus;
import com.dsdms.order.PaymentStatus;
import com.dsdms.order.Stage;

import java.math.BigDecimal;
import java.time.LocalDate;

public record OrderSummary(long id, String orderNo, long customerId, String customerName, Integer quantityLitres,
        LocalDate requestedDeliveryDate, Stage stage, OrderStatus orderStatus, DeliveryStatus deliveryStatus,
        PaymentStatus paymentStatus, BigDecimal totalAmount, BigDecimal balance) {
}
