package com.dsdms.user;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    /** Expects an already-normalized username. */
    Optional<AppUser> findByUsername(String normalized);

    long countByActiveTrueAndRolesContaining(Role role);

    /**
     * Locks (SELECT ... FOR UPDATE) every active user holding {@code role}, in id order so that concurrent
     * callers queue instead of deadlocking. Must run inside a transaction.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select u from AppUser u where u.active = true and :role member of u.roles order by u.id")
    List<AppUser> lockActiveWithRole(@Param("role") Role role);

    /** {@code pattern} is a lower-case LIKE pattern using backslash as the escape character. */
    @Query("""
            select u from AppUser u
            where (lower(u.username) like :pattern escape '\\' or lower(u.fullName) like :pattern escape '\\')
              and (:active is null or u.active = :active)
            """)
    Page<AppUser> search(@Param("pattern") String pattern, @Param("active") Boolean active, Pageable pageable);
}
