package com.dsdms.common;

import java.util.Locale;

/** Small text helpers shared by the services. */
public final class Strings {

    private Strings() {
    }

    /** Trimmed text, or null when it is null or blank. */
    public static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    /** A lower-case "contains" LIKE pattern with backslash as the escape character; "%" for no search text. */
    public static String likePattern(String q) {
        if (q == null || q.isBlank()) {
            return "%";
        }
        String escaped = q.trim().toLowerCase(Locale.ROOT)
                .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
        return "%" + escaped + "%";
    }
}
