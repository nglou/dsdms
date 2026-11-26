package com.dsdms.common;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class GlobalExceptionHandlerIT extends IntegrationTest {

    @Test
    void apiExceptionBecomesProblem() {
        rest.get().uri("/api/v1/test/api-exception").exchange()
                .expectStatus().isEqualTo(409)
                .expectBody()
                .jsonPath("$.code").isEqualTo("DEMO")
                .jsonPath("$.detail").isEqualTo("x")
                .jsonPath("$.status").isEqualTo(409)
                .jsonPath("$.title").isEqualTo("Conflict");
    }

    @Test
    void validationErrorListsFields() {
        rest.post().uri("/api/v1/test/validate")
                .header("Content-Type", "application/json").body("{}").exchange()
                .expectStatus().isBadRequest()
                .expectBody()
                .jsonPath("$.code").isEqualTo("VALIDATION_FAILED")
                .jsonPath("$.errors[0].field").isEqualTo("name")
                .jsonPath("$.errors[0].message").isNotEmpty()
                .jsonPath("$.properties").doesNotExist();
    }

    @Test
    void unexpectedErrorHidesDetails() {
        rest.get().uri("/api/v1/test/unexpected").exchange()
                .expectStatus().isEqualTo(500)
                .expectBody()
                .jsonPath("$.code").isEqualTo("INTERNAL_ERROR")
                .jsonPath("$.detail").isEqualTo("An unexpected error occurred.");

        String raw = rest.get().uri("/api/v1/test/unexpected").exchange()
                .expectBody(String.class).returnResult().getResponseBody();
        assertThat(raw).doesNotContain("secret").doesNotContain("IllegalStateException");
    }
}
