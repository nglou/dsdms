package com.dsdms.common;

import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;

/** One rule for every paged list: size defaults to 50 and is capped at 200, the page is never negative. */
public final class Paging {

    private static final int DEFAULT_SIZE = 50;
    private static final int MAX_SIZE = 200;

    private Paging() {
    }

    public static PageRequest request(int page, int size, Sort sort) {
        int safeSize = size < 1 ? DEFAULT_SIZE : Math.min(size, MAX_SIZE);
        return PageRequest.of(Math.max(page, 0), safeSize, sort);
    }
}
