package com.dsdms.price;

import com.dsdms.common.ApiException;
import com.dsdms.price.dto.PriceChangeRequest;
import com.dsdms.price.dto.PriceResponse;
import jakarta.validation.Valid;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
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
@RequestMapping("/api/v1/prices")
public class PriceController {

    private final PriceService service;

    public PriceController(PriceService service) {
        this.service = service;
    }

    @GetMapping
    public List<PriceResponse> list(@RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return service.list(from, to);
    }

    @GetMapping("/current")
    public PriceResponse current() {
        return service.currentResponse().orElseThrow(
                () -> new ApiException(HttpStatus.NOT_FOUND, "PRICE_NOT_FOUND", "No base price has been set yet."));
    }

    @GetMapping("/scheduled")
    public List<PriceResponse> scheduled() {
        return service.scheduled();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasRole('MANAGEMENT')")
    public PriceResponse create(@Valid @RequestBody PriceChangeRequest request) {
        return service.create(request);
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('MANAGEMENT')")
    public PriceResponse update(@PathVariable long id, @Valid @RequestBody PriceChangeRequest request) {
        return service.update(id, request);
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('MANAGEMENT')")
    public void delete(@PathVariable long id, @RequestParam int version) {
        service.delete(id, version);
    }
}
