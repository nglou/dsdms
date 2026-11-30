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
}
