package com.dsdms.user;

import com.dsdms.support.IntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/** Proves the queries behind the last-manager guard count the right users. */
class ManagerCountIT extends IntegrationTest {

    @Autowired AppUserRepository users;
    @Autowired TransactionTemplate tx;

    private void seed(String name, boolean active, Set<Role> roles) {
        AppUser u = new AppUser(name, "x", name, roles, false);
        u.setActive(active);
        users.save(u);
    }

    @Test
    void countsOnlyActiveManagersOnce() {
        seed("m-active", true, Set.of(Role.MANAGEMENT));
        seed("m-inactive", false, Set.of(Role.MANAGEMENT));
        seed("sales", true, Set.of(Role.SALES));
        seed("both", true, Set.of(Role.SALES, Role.MANAGEMENT));
        seed("inactive-both", false, Set.of(Role.SALES, Role.MANAGEMENT));

        assertThat(users.countByActiveTrueAndRolesContaining(Role.MANAGEMENT)).isEqualTo(2);
        List<String> locked = tx.execute(s -> users.lockActiveWithRole(Role.MANAGEMENT).stream()
                .map(AppUser::getUsername).toList());
        assertThat(locked).containsExactly("m-active", "both");
    }
}
