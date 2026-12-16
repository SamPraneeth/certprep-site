package org.certprep.api.auth;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;

import java.util.concurrent.atomic.AtomicInteger;
import org.certprep.api.auth.AccountRepository.Account;
import org.certprep.api.auth.AccountRepository.AccountUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockMvcRequestBuilders;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers;
import org.springframework.web.context.WebApplicationContext;

/** For tests: a real account row, and a request that acts as that account. The hash is not a real password's. */
public final class TestAccounts {

    private static final AtomicInteger COUNTER = new AtomicInteger();

    private TestAccounts() {
    }

    public static RequestPostProcessor signedIn(JdbcTemplate jdbc) {
        String email = "tester" + COUNTER.incrementAndGet() + "-" + System.nanoTime() + "@example.test";
        String hash = "{bcrypt}not-a-real-hash";
        jdbc.update("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, CURRENT_TIMESTAMP)", email, hash);
        long id = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email);
        return user(new AccountUser(new Account(id, email, hash)));
    }

    /** A MockMvc whose every request acts as one new signed-in account. */
    public static MockMvc mvcSignedIn(WebApplicationContext context, JdbcTemplate jdbc) {
        return MockMvcBuilders.webAppContextSetup(context).apply(SecurityMockMvcConfigurers.springSecurity())
                .defaultRequest(MockMvcRequestBuilders.get("/").with(signedIn(jdbc))).build();
    }
}
