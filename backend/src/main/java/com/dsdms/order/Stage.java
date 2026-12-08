package com.dsdms.order;

/** The business stage names of 01-workflow section 1. Payment stages arrive with M3. */
public enum Stage {
    NEW("New"),
    AWAITING_APPROVAL("Awaiting approval"),
    CONFIRMED("Confirmed"),
    FOR_DELIVERY("For Delivery Schedule"),
    DELIVERED("Customer Received"),
    COMPLETED("Completed"),
    CANCELLED("Cancelled");

    private final String label;

    Stage(String label) {
        this.label = label;
    }

    public String label() {
        return label;
    }

    /** The single stage an order shows: a confirmed order is FOR_DELIVERY until it is delivered. */
    public static Stage of(SalesOrder o) {
        return switch (o.getOrderStatus()) {
            case NEW -> NEW;
            case AWAITING_APPROVAL -> AWAITING_APPROVAL;
            case CANCELLED -> CANCELLED;
            case COMPLETED -> COMPLETED;
            case CONFIRMED -> o.getDeliveryStatus() == DeliveryStatus.DELIVERED ? DELIVERED : FOR_DELIVERY;
        };
    }

    /**
     * The order-list filter for this stage, the inverse of {@link #of}: {@code null} in a field means "no
     * condition". A confirmed order always has a delivery status (constraint sales_order_delivery_iff_confirmed).
     */
    public record Filter(OrderStatus statusIs, OrderStatus statusIsNot, DeliveryStatus deliveryIs,
            DeliveryStatus deliveryIsNot) {

        public static final Filter NONE = new Filter(null, null, null, null);
    }

    public Filter filter() {
        return switch (this) {
            case NEW -> new Filter(OrderStatus.NEW, null, null, null);
            case AWAITING_APPROVAL -> new Filter(OrderStatus.AWAITING_APPROVAL, null, null, null);
            case CONFIRMED -> new Filter(OrderStatus.CONFIRMED, null, null, null);
            case FOR_DELIVERY -> new Filter(OrderStatus.CONFIRMED, null, null, DeliveryStatus.DELIVERED);
            case DELIVERED -> new Filter(null, OrderStatus.CANCELLED, DeliveryStatus.DELIVERED, null);
            case COMPLETED -> new Filter(OrderStatus.COMPLETED, null, null, null);
            case CANCELLED -> new Filter(OrderStatus.CANCELLED, null, null, null);
        };
    }
}
