package com.dsdms.order;

/** One list row: the order and its customer's name, read together by {@link SalesOrderRepository#search}. */
public record OrderRow(SalesOrder order, String customerName) {
}
