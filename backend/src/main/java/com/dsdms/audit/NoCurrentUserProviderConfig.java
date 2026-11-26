package com.dsdms.audit;

import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.util.Optional;

/** Default until the security principal exists (Task 5 supplies the real bean). */
@Configuration(proxyBeanMethods = false)
class NoCurrentUserProviderConfig {

    @Bean
    @ConditionalOnMissingBean(CurrentUserProvider.class)
    CurrentUserProvider noCurrentUserProvider() {
        return Optional::empty;
    }
}
