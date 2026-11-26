package com.dsdms.common;

import com.dsdms.audit.CurrentUserProvider;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.data.auditing.DateTimeProvider;
import org.springframework.data.domain.AuditorAware;
import org.springframework.data.jpa.repository.config.EnableJpaAuditing;

import java.util.Optional;

@Configuration(proxyBeanMethods = false)
@EnableJpaAuditing(dateTimeProviderRef = "auditingDateTimeProvider")
class JpaAuditingConfig {

    @Bean
    AuditorAware<Long> auditorAware(CurrentUserProvider currentUser) {
        return currentUser::currentUserId;
    }

    /** Audit timestamps come from the business clock so tests can fix time. */
    @Bean
    DateTimeProvider auditingDateTimeProvider(BusinessClock clock) {
        return () -> Optional.of(clock.now());
    }
}
