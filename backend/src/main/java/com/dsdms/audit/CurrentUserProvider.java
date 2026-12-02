package com.dsdms.audit;

import java.util.Optional;

/** Id of the user making the current request, if any. */
public interface CurrentUserProvider {

    Optional<Long> currentUserId();

    /** The id for a "created by / done by" column: null when nobody is logged in. */
    default Long currentUserIdOrNull() {
        return currentUserId().orElse(null);
    }
}
