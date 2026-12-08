package com.dsdms.stock.dto;

public record VerifyResponse(int onHand, int committed, int logOnHand, int logCommitted, boolean matches) {
}
