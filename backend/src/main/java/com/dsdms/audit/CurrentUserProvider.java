package com.dsdms.audit;

import java.util.Optional;

/** Id of the user making the current request, if any. */
public interface CurrentUserProvider {

    Optional<Long> currentUserId();
}
