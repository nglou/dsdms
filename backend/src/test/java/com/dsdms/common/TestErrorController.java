package com.dsdms.common;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Test-only endpoints that raise each kind of error. Lives in the test source tree, never in the jar. */
@RestController
@RequestMapping("/api/v1/test")
class TestErrorController {

    record Body(@NotBlank String name) {
    }

    @GetMapping("/api-exception")
    void apiException() {
        throw new ApiException(HttpStatus.CONFLICT, "DEMO", "x");
    }

    @PostMapping("/validate")
    void validate(@Valid @RequestBody Body body) {
    }

    @GetMapping("/validated-param")
    void validatedParam(@RequestParam @Size(min = 3) String q) {
    }

    @GetMapping("/denied")
    void denied() {
        throw new org.springframework.security.access.AccessDeniedException("no");
    }

    @GetMapping("/unexpected")
    void unexpected() {
        throw new IllegalStateException("secret");
    }
}
