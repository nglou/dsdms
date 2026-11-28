package com.dsdms.common;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.ZoneId;

/**
 * Application settings bound from {@code app.*}. The admin credentials have no defaults and are
 * only used to bootstrap the first user.
 */
@ConfigurationProperties(prefix = "app")
public record AppProperties(ZoneId timezone, boolean cookieSecure, Admin admin) {

    public record Admin(String username, String password) {
    }
}
