package com.dsdms.stock;

import com.dsdms.common.PageResponse;
import com.dsdms.stock.dto.CostResetRequest;
import com.dsdms.stock.dto.MovementResponse;
import com.dsdms.stock.dto.ReceiptRequest;
import com.dsdms.stock.dto.StockAdjustmentRequest;
import com.dsdms.stock.dto.StockResponse;
import com.dsdms.stock.dto.VerifyResponse;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/v1/stock")
public class StockController {

    private static final String RECEIVERS = "hasAnyRole('INVENTORY','MANAGEMENT')";

    private final StockService service;

    public StockController(StockService service) {
        this.service = service;
    }

    @GetMapping
    public StockResponse current(Authentication auth) {
        return CostVisibility.forCaller(service.current(), auth);
    }

    @GetMapping("/movements")
    public PageResponse<MovementResponse> movements(
            @RequestParam(name = "type", required = false) List<MovementType> types,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(defaultValue = "0") int page, @RequestParam(defaultValue = "50") int size,
            Authentication auth) {
        PageResponse<MovementResponse> result = service.movements(types == null ? Set.of() : Set.copyOf(types),
                from, to, page, size);
        return new PageResponse<>(result.content().stream().map(m -> CostVisibility.forCaller(m, auth)).toList(),
                result.totalElements(), result.number(), result.size());
    }

    @PostMapping("/receipts")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(RECEIVERS)
    public MovementResponse receive(@Valid @RequestBody ReceiptRequest request, Authentication auth) {
        return CostVisibility.forCaller(service.receive(request), auth);
    }

    @PostMapping("/adjustments")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(RECEIVERS)
    public MovementResponse adjust(@Valid @RequestBody StockAdjustmentRequest request, Authentication auth) {
        return CostVisibility.forCaller(service.adjust(request), auth);
    }

    @PostMapping("/cost-reset")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public MovementResponse resetCost(@Valid @RequestBody CostResetRequest request, Authentication auth) {
        return CostVisibility.forCaller(service.resetCost(request), auth);
    }

    @GetMapping("/verify")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public VerifyResponse verify() {
        return service.verify();
    }
}
