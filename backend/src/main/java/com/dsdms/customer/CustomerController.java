package com.dsdms.customer;

import com.dsdms.common.PageResponse;
import com.dsdms.customer.dto.AddressRequest;
import com.dsdms.customer.dto.AddressResponse;
import com.dsdms.customer.dto.CustomerRequest;
import com.dsdms.customer.dto.CustomerResponse;
import com.dsdms.customer.dto.CustomerSummary;
import com.dsdms.customer.dto.PriceAdjustmentRequest;
import com.dsdms.customer.dto.QuoteResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/customers")
public class CustomerController {

    private static final String READ = "hasAnyRole('SALES','DELIVERY','PAYMENTS','MANAGEMENT')";
    private static final String WRITE = "hasAnyRole('SALES','MANAGEMENT')";

    private final CustomerService service;

    public CustomerController(CustomerService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize(READ)
    public PageResponse<CustomerSummary> list(@RequestParam(required = false) String q,
            @RequestParam(required = false) Boolean active,
            @RequestParam(required = false) PaymentTerm term,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "50") int size) {
        return service.list(q, active, term, page, size);
    }

    @GetMapping("/{id}")
    @PreAuthorize(READ)
    public CustomerResponse get(@PathVariable long id) {
        return service.get(id);
    }

    @GetMapping("/{id}/quote")
    @PreAuthorize(READ)
    public QuoteResponse quote(@PathVariable long id) {
        return service.quote(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public CustomerResponse create(@Valid @RequestBody CustomerRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize(WRITE)
    public CustomerResponse update(@PathVariable long id, @Valid @RequestBody CustomerRequest request) {
        return service.update(id, request);
    }

    @PutMapping("/{id}/price-adjustment")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public CustomerResponse setAdjustment(@PathVariable long id, @Valid @RequestBody PriceAdjustmentRequest request) {
        return service.setAdjustment(id, request);
    }

    @PostMapping("/{id}/addresses")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize(WRITE)
    public AddressResponse addAddress(@PathVariable long id, @Valid @RequestBody AddressRequest request) {
        return service.addAddress(id, request);
    }

    @PutMapping("/{id}/addresses/{addressId}")
    @PreAuthorize(WRITE)
    public AddressResponse updateAddress(@PathVariable long id, @PathVariable long addressId,
            @Valid @RequestBody AddressRequest request) {
        return service.updateAddress(id, addressId, request);
    }
}
