package com.dsdms.user;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AppUserRepository extends JpaRepository<AppUser, Long> {

    /** Expects an already-normalized username. */
    Optional<AppUser> findByUsername(String normalized);

    long countByActiveTrueAndRolesContaining(Role role);
}
