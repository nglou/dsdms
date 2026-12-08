package com.dsdms.order;

import com.dsdms.common.AuditableEntity;
import com.dsdms.customer.PaymentTerm;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Table;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/** A customer order (03 section 5). Prices and totals are filled when the order is confirmed. */
@Entity
@Table(name = "sales_order")
public class SalesOrder extends AuditableEntity {

    @Column(name = "order_no", nullable = false, updatable = false, unique = true)
    private String orderNo;

    @Enumerated(EnumType.STRING)
    @Column(name = "order_type", nullable = false, updatable = false)
    private OrderType orderType = OrderType.STANDARD;

    @Column(name = "customer_id", nullable = false, updatable = false)
    private Long customerId;

    @Column(name = "delivery_address_id", nullable = false)
    private Long deliveryAddressId;

    @Column(name = "quantity_litres")
    private Integer quantityLitres;

    @Column(name = "requested_delivery_date", nullable = false)
    private LocalDate requestedDeliveryDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_term", nullable = false)
    private PaymentTerm paymentTerm;

    @Column(name = "postpaid_days")
    private Integer postpaidDays;

    @Enumerated(EnumType.STRING)
    @Column(name = "expected_payment_method", nullable = false)
    private PaymentMethod expectedPaymentMethod;

    @Column(name = "invoice_requested", nullable = false)
    private boolean invoiceRequested;

    @Column(name = "invoice_no")
    private String invoiceNo;

    @Column(name = "invoice_date")
    private LocalDate invoiceDate;

    @Enumerated(EnumType.STRING)
    @Column(name = "order_status", nullable = false)
    private OrderStatus orderStatus = OrderStatus.NEW;

    @Enumerated(EnumType.STRING)
    @Column(name = "delivery_status")
    private DeliveryStatus deliveryStatus;

    @Enumerated(EnumType.STRING)
    @Column(name = "payment_status", nullable = false)
    private PaymentStatus paymentStatus = PaymentStatus.UNPAID;

    @Column(name = "base_price_id")
    private Long basePriceId;

    @Column(name = "base_price", precision = 12, scale = 4)
    private BigDecimal basePrice;

    @Column(name = "price_adjustment", precision = 12, scale = 4)
    private BigDecimal priceAdjustment;

    @Column(name = "unit_price", precision = 12, scale = 4)
    private BigDecimal unitPrice;

    @Column(name = "price_overridden", nullable = false)
    private boolean priceOverridden;

    @Column(name = "price_override_reason")
    private String priceOverrideReason;

    @JdbcTypeCode(SqlTypes.ARRAY)
    @Column(name = "approval_reasons", columnDefinition = "text[]")
    private String[] approvalReasons;

    @Column(name = "submitted_at")
    private Instant submittedAt;

    @Column(name = "submitted_by")
    private Long submittedBy;

    @Column(name = "approved_at")
    private Instant approvedAt;

    @Column(name = "approved_by")
    private Long approvedBy;

    @Column(name = "review_id")
    private Long reviewId;

    @Column(name = "old_price_litres_taken", nullable = false)
    private int oldPriceLitresTaken;

    @Column(name = "total_amount", precision = 14, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "amount_paid", nullable = false, precision = 14, scale = 2)
    private BigDecimal amountPaid = BigDecimal.ZERO;

    @Column(name = "payment_due_date")
    private LocalDate paymentDueDate;

    @Column(name = "confirmed_at")
    private Instant confirmedAt;

    @Column(name = "confirmed_by")
    private Long confirmedBy;

    @Column(name = "delivered_at")
    private Instant deliveredAt;

    @Column(name = "delivered_by")
    private Long deliveredBy;

    @Column(name = "cancelled_at")
    private Instant cancelledAt;

    @Column(name = "cancelled_by")
    private Long cancelledBy;

    @Column(name = "cancel_reason")
    private String cancelReason;

    @Column
    private String notes;

    protected SalesOrder() {
    }

    public SalesOrder(String orderNo, Long customerId) {
        this.orderNo = orderNo;
        this.customerId = customerId;
    }

    public String getOrderNo() { return orderNo; }
    public OrderType getOrderType() { return orderType; }
    public Long getCustomerId() { return customerId; }
    public Long getDeliveryAddressId() { return deliveryAddressId; }
    public void setDeliveryAddressId(Long deliveryAddressId) { this.deliveryAddressId = deliveryAddressId; }
    public Integer getQuantityLitres() { return quantityLitres; }
    public void setQuantityLitres(Integer quantityLitres) { this.quantityLitres = quantityLitres; }
    public LocalDate getRequestedDeliveryDate() { return requestedDeliveryDate; }
    public void setRequestedDeliveryDate(LocalDate requestedDeliveryDate) { this.requestedDeliveryDate = requestedDeliveryDate; }
    public PaymentTerm getPaymentTerm() { return paymentTerm; }
    public void setPaymentTerm(PaymentTerm paymentTerm) { this.paymentTerm = paymentTerm; }
    public Integer getPostpaidDays() { return postpaidDays; }
    public void setPostpaidDays(Integer postpaidDays) { this.postpaidDays = postpaidDays; }
    public PaymentMethod getExpectedPaymentMethod() { return expectedPaymentMethod; }
    public void setExpectedPaymentMethod(PaymentMethod expectedPaymentMethod) { this.expectedPaymentMethod = expectedPaymentMethod; }
    public boolean isInvoiceRequested() { return invoiceRequested; }
    public void setInvoiceRequested(boolean invoiceRequested) { this.invoiceRequested = invoiceRequested; }
    public String getInvoiceNo() { return invoiceNo; }
    public void setInvoiceNo(String invoiceNo) { this.invoiceNo = invoiceNo; }
    public LocalDate getInvoiceDate() { return invoiceDate; }
    public void setInvoiceDate(LocalDate invoiceDate) { this.invoiceDate = invoiceDate; }
    public OrderStatus getOrderStatus() { return orderStatus; }
    public void setOrderStatus(OrderStatus orderStatus) { this.orderStatus = orderStatus; }
    public DeliveryStatus getDeliveryStatus() { return deliveryStatus; }
    public void setDeliveryStatus(DeliveryStatus deliveryStatus) { this.deliveryStatus = deliveryStatus; }
    public PaymentStatus getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(PaymentStatus paymentStatus) { this.paymentStatus = paymentStatus; }
    public Long getBasePriceId() { return basePriceId; }
    public void setBasePriceId(Long basePriceId) { this.basePriceId = basePriceId; }
    public BigDecimal getBasePrice() { return basePrice; }
    public void setBasePrice(BigDecimal basePrice) { this.basePrice = basePrice; }
    public BigDecimal getPriceAdjustment() { return priceAdjustment; }
    public void setPriceAdjustment(BigDecimal priceAdjustment) { this.priceAdjustment = priceAdjustment; }
    public BigDecimal getUnitPrice() { return unitPrice; }
    public void setUnitPrice(BigDecimal unitPrice) { this.unitPrice = unitPrice; }
    public boolean isPriceOverridden() { return priceOverridden; }
    public void setPriceOverridden(boolean priceOverridden) { this.priceOverridden = priceOverridden; }
    public String getPriceOverrideReason() { return priceOverrideReason; }
    public void setPriceOverrideReason(String priceOverrideReason) { this.priceOverrideReason = priceOverrideReason; }
    public String[] getApprovalReasons() { return approvalReasons; }
    public void setApprovalReasons(String[] approvalReasons) { this.approvalReasons = approvalReasons; }
    public Instant getSubmittedAt() { return submittedAt; }
    public void setSubmittedAt(Instant submittedAt) { this.submittedAt = submittedAt; }
    public Long getSubmittedBy() { return submittedBy; }
    public void setSubmittedBy(Long submittedBy) { this.submittedBy = submittedBy; }
    public Instant getApprovedAt() { return approvedAt; }
    public void setApprovedAt(Instant approvedAt) { this.approvedAt = approvedAt; }
    public Long getApprovedBy() { return approvedBy; }
    public void setApprovedBy(Long approvedBy) { this.approvedBy = approvedBy; }
    public Long getReviewId() { return reviewId; }
    public void setReviewId(Long reviewId) { this.reviewId = reviewId; }
    public int getOldPriceLitresTaken() { return oldPriceLitresTaken; }
    public void setOldPriceLitresTaken(int oldPriceLitresTaken) { this.oldPriceLitresTaken = oldPriceLitresTaken; }
    public BigDecimal getTotalAmount() { return totalAmount; }
    public void setTotalAmount(BigDecimal totalAmount) { this.totalAmount = totalAmount; }
    public BigDecimal getAmountPaid() { return amountPaid; }
    public void setAmountPaid(BigDecimal amountPaid) { this.amountPaid = amountPaid; }
    public LocalDate getPaymentDueDate() { return paymentDueDate; }
    public void setPaymentDueDate(LocalDate paymentDueDate) { this.paymentDueDate = paymentDueDate; }
    public Instant getConfirmedAt() { return confirmedAt; }
    public void setConfirmedAt(Instant confirmedAt) { this.confirmedAt = confirmedAt; }
    public Long getConfirmedBy() { return confirmedBy; }
    public void setConfirmedBy(Long confirmedBy) { this.confirmedBy = confirmedBy; }
    public Instant getDeliveredAt() { return deliveredAt; }
    public void setDeliveredAt(Instant deliveredAt) { this.deliveredAt = deliveredAt; }
    public Long getDeliveredBy() { return deliveredBy; }
    public void setDeliveredBy(Long deliveredBy) { this.deliveredBy = deliveredBy; }
    public Instant getCancelledAt() { return cancelledAt; }
    public void setCancelledAt(Instant cancelledAt) { this.cancelledAt = cancelledAt; }
    public Long getCancelledBy() { return cancelledBy; }
    public void setCancelledBy(Long cancelledBy) { this.cancelledBy = cancelledBy; }
    public String getCancelReason() { return cancelReason; }
    public void setCancelReason(String cancelReason) { this.cancelReason = cancelReason; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
}
