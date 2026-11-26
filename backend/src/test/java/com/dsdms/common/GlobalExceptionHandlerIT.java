package com.dsdms.common;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.Import;

import static org.assertj.core.api.Assertions.assertThat;

@Import(TestPermitAllSecurityConfig.class)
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
        String raw = rest.get().uri("/api/v1/test/unexpected").exchange()
                .expectStatus().isEqualTo(500)
                .expectBody(String.class).returnResult().getResponseBody();
        assertThat(raw).contains("\"code\":\"INTERNAL_ERROR\"").contains("An unexpected error occurred.")
                .doesNotContain("secret").doesNotContain("IllegalStateException");
    }

    @Test
    void malformedJsonIsMalformedRequest() {
        rest.post().uri("/api/v1/test/validate")
                .header("Content-Type", "application/json").body("{not json").exchange()
                .expectStatus().isBadRequest()
                .expectBody()
                .jsonPath("$.code").isEqualTo("MALFORMED_REQUEST")
                .jsonPath("$.detail").isEqualTo("Malformed request body.");
    }

    @Test
    void unknownUrlIsNotFound() {
        rest.get().uri("/api/v1/test/nope").exchange()
                .expectStatus().isNotFound()
                .expectBody().jsonPath("$.code").isEqualTo("NOT_FOUND");
    }

    @Test
    void wrongMethodIsMethodNotAllowed() {
        rest.post().uri("/api/v1/test/api-exception").exchange()
                .expectStatus().isEqualTo(405)
                .expectBody().jsonPath("$.code").isEqualTo("METHOD_NOT_ALLOWED");
    }

    @Test
    void invalidRequestParamListsErrors() {
        rest.get().uri("/api/v1/test/validated-param?q=ab").exchange()
                .expectStatus().isBadRequest()
                .expectBody()
                .jsonPath("$.code").isEqualTo("VALIDATION_FAILED")
                .jsonPath("$.errors[0].field").isEqualTo("q")
                .jsonPath("$.errors[0].message").isNotEmpty();
    }

    @Test
    void accessDeniedIsForbiddenProblem() {
        rest.get().uri("/api/v1/test/denied").exchange()
                .expectStatus().isForbidden()
                .expectBody().jsonPath("$.code").isEqualTo("FORBIDDEN");
    }
}
