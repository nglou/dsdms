package com.dsdms.common;

import java.util.HashMap;
import java.util.Map;
import java.util.function.Function;

/** Builds the id to display-name maps that list and detail responses use. */
public final class Lookups {

    private Lookups() {
    }

    public static <T> Map<Long, String> names(Iterable<T> rows, Function<T, Long> id, Function<T, String> name) {
        Map<Long, String> names = new HashMap<>();
        for (T row : rows) {
            names.put(id.apply(row), name.apply(row));
        }
        return names;
    }
}
