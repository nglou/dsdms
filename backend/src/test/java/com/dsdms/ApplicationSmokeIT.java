package com.dsdms;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;

class ApplicationSmokeIT extends IntegrationTest {

    @Test
    void healthIsUp() {
        rest.get().uri("/actuator/health").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.status").isEqualTo("UP");
    }

    @Test
    void infoShowsVersion() {
        rest.get().uri("/actuator/info").exchange()
                .expectStatus().isOk()
                .expectBody().jsonPath("$.build.version").isEqualTo("0.1.0");
    }
}
