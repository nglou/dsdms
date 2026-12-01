package com.dsdms.order;

import com.dsdms.common.PageResponse;
import com.dsdms.order.dto.ApproveRequest;
import com.dsdms.order.dto.ConfirmRequest;
import com.dsdms.order.dto.HistoryEntry;
import com.dsdms.order.dto.InvoiceRequest;
import com.dsdms.order.dto.OrderRequest;
import com.dsdms.order.dto.OrderResponse;
import com.dsdms.order.dto.OrderSummary;
import com.dsdms.order.dto.ReasonRequest;
import com.dsdms.order.dto.VersionRequest;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/v1/orders")
public class OrderController {

    private static final String READ = "hasAnyRole('SALES','DELIVERY','PAYMENTS','INVENTORY','MANAGEMENT')";
    private static final String WRITE = "hasAnyRole('SALES','MANAGEMENT')";
    private static final String INVOICE = "hasAnyRole('SALES','PAYMENTS','MANAGEMENT')";

    private final OrderService service;

    public OrderController(OrderService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize(READ)
    public PageResponse<OrderSummary> list(@RequestParam(required = false) Stage stage,
            @RequestParam(required = false) Long customerId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(required = false) String q,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return service.list(stage, customerId, from, to, q, page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize(READ)
    public OrderResponse get(@PathVariable long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public OrderResponse create(@Valid @RequestBody OrderRequest request, Authentication auth) {
        return service.create(request, isManagement(auth));
    }

    @PutMapping("/{id}")
    @PreAuthorize(WRITE)
    public OrderResponse update(@PathVariable long id, @Valid @RequestBody OrderRequest request,
            Authentication auth) {
        return service.update(id, request, isManagement(auth));
    }

    @PostMapping("/{id}/confirm")
    @PreAuthorize(WRITE)
    public OrderResponse confirm(@PathVariable long id, @Valid @RequestBody ConfirmRequest request,
            Authentication auth) {
        return service.confirm(id, request, isManagement(auth));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize(WRITE)
    public OrderResponse cancel(@PathVariable long id, @Valid @RequestBody ReasonRequest request) {
        return service.cancel(id, request);
    }

    @PostMapping("/{id}/submit")
    @PreAuthorize(WRITE)
    public OrderResponse submit(@PathVariable long id, @Valid @RequestBody VersionRequest request) {
        return service.submit(id, request);
    }

    @PostMapping("/{id}/withdraw")
    @PreAuthorize(WRITE)
    public OrderResponse withdraw(@PathVariable long id, @Valid @RequestBody VersionRequest request) {
        return service.withdraw(id, request);
    }

    @PostMapping("/{id}/approve")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public OrderResponse approve(@PathVariable long id, @Valid @RequestBody ApproveRequest request) {
        return service.approve(id, request);
    }

    @PostMapping("/{id}/return")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public OrderResponse returnToSales(@PathVariable long id, @Valid @RequestBody ReasonRequest request) {
        return service.returnToSales(id, request);
    }

    @PostMapping("/{id}/deliver")
    @PreAuthorize("hasAnyRole('DELIVERY','MANAGEMENT')")
    public OrderResponse markDelivered(@PathVariable long id, @Valid @RequestBody VersionRequest request) {
        return service.markDelivered(id, request);
    }

    @PostMapping("/{id}/undo-delivery")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public OrderResponse undoDelivered(@PathVariable long id, @Valid @RequestBody ReasonRequest request) {
        return service.undoDelivered(id, request);
    }

    @GetMapping("/{id}/history")
    @PreAuthorize(READ)
    public List<HistoryEntry> history(@PathVariable long id) {
        return service.history(id);
    }

    @PutMapping("/{id}/invoice")
    @PreAuthorize(INVOICE)
    public OrderResponse setInvoice(@PathVariable long id, @Valid @RequestBody InvoiceRequest request) {
        return service.setInvoice(id, request);
    }

    private static boolean isManagement(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_MANAGEMENT".equals(a.getAuthority()));
    }
}
