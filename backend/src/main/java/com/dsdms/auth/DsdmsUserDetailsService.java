package com.dsdms.auth;

import com.dsdms.common.ApiException;
import com.dsdms.user.AppUserRepository;
import com.dsdms.user.UsernameNormalizer;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

@Service
public class DsdmsUserDetailsService implements UserDetailsService {

    private final AppUserRepository users;
    private final UsernameNormalizer normalizer;

    public DsdmsUserDetailsService(AppUserRepository users, UsernameNormalizer normalizer) {
        this.users = users;
        this.normalizer = normalizer;
    }

    @Override
    public UserDetails loadUserByUsername(String username) {
        String normalized;
        try {
            normalized = normalizer.normalize(username);
        } catch (ApiException e) {
            throw new UsernameNotFoundException("invalid username");
        }
        return users.findByUsername(normalized).map(DsdmsPrincipal::of)
                .orElseThrow(() -> new UsernameNotFoundException("unknown user"));
    }
}
