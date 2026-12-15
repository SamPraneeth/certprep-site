package org.certprep.api.auth;

import java.util.Map;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.ProviderManager;
import org.springframework.security.authentication.dao.DaoAuthenticationProvider;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.DelegatingPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.context.HttpSessionSecurityContextRepository;
import org.springframework.security.web.context.SecurityContextRepository;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;

/**
 * Sign-in is kept in the server's session (an HttpOnly cookie); page scripts never see it.
 * Every endpoint stays open to guests: what a caller may see is decided by who owns the data.
 * POSTs need the CSRF token: the API sets it in the XSRF-TOKEN cookie, and Angular's HttpClient
 * sends it back in the X-XSRF-TOKEN header.
 */
@Configuration
public class SecurityConfig {

    /** BCrypt with cost 12. Hashes are stored as {bcrypt}..., so another encoder can be added later. */
    @Bean
    PasswordEncoder passwordEncoder() {
        return new DelegatingPasswordEncoder("bcrypt", Map.of("bcrypt", new BCryptPasswordEncoder(12)));
    }

    @Bean
    CookieCsrfTokenRepository csrfTokenRepository() {
        CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
        repository.setCookiePath("/");
        repository.setCookieCustomizer(c -> c.sameSite("Lax"));
        return repository;
    }

    @Bean
    SecurityContextRepository securityContextRepository() {
        return new HttpSessionSecurityContextRepository();
    }

    @Bean
    AuthenticationManager authenticationManager(AccountRepository accounts, PasswordEncoder encoder) {
        DaoAuthenticationProvider provider = new DaoAuthenticationProvider(accounts::loadUser);
        provider.setPasswordEncoder(encoder);
        return new ProviderManager(provider);
    }

    @Bean
    SecurityFilterChain securityFilterChain(HttpSecurity http, CookieCsrfTokenRepository csrfTokens,
            SecurityContextRepository contexts) throws Exception {
        http.authorizeHttpRequests(a -> a.anyRequest().permitAll())
                .csrf(c -> c.spa().csrfTokenRepository(csrfTokens))
                .securityContext(s -> s.securityContextRepository(contexts))
                .formLogin(f -> f.disable())
                .httpBasic(b -> b.disable())
                .logout(l -> l.disable())
                .requestCache(r -> r.disable())
                .exceptionHandling(e -> e
                        .accessDeniedHandler((req, res, ex) -> JsonErrors.write(res, HttpStatus.FORBIDDEN,
                                "The page is out of date. Reload it and try again.", "csrf"))
                        .authenticationEntryPoint((req, res, ex) -> JsonErrors.write(res, HttpStatus.UNAUTHORIZED,
                                "Sign in first.", "sign-in-needed")));
        return http.build();
    }
}
