package org.certprep.api.auth;

import org.certprep.api.auth.AccountRepository.AccountUser;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** The signed-in account. The security filter chain lets no one reach the endpoints that use this signed out. */
@Component
public class CurrentUser {

    public long id() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AccountUser user) {
            return user.id();
        }
        throw new IllegalStateException("No signed-in account; SecurityConfig should have answered 401");
    }
}
