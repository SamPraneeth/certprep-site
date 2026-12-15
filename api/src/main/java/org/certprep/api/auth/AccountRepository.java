package org.certprep.api.auth;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.authority.AuthorityUtils;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Repository;

/** Accounts in the users table. Emails are stored trimmed and lower-cased. */
@Repository
public class AccountRepository {

    public record Account(long id, String email, String passwordHash) {
    }

    /** The signed-in account as Spring Security holds it: the email is the user name, plus the id. */
    public static class AccountUser extends User {
        private final long id;

        AccountUser(Account a) {
            super(a.email(), a.passwordHash(), AuthorityUtils.createAuthorityList("ROLE_USER"));
            this.id = a.id();
        }

        public long id() {
            return id;
        }
    }

    private final JdbcTemplate jdbc;

    AccountRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<Account> findByEmail(String email) {
        List<Account> rows = jdbc.query("SELECT id, email, password_hash FROM users WHERE email = ?",
                (rs, i) -> new Account(rs.getLong("id"), rs.getString("email"), rs.getString("password_hash")), email);
        return rows.stream().findFirst();
    }

    /** Throws DuplicateKeyException if the email is taken. */
    public long create(String email, String passwordHash) {
        jdbc.update("INSERT INTO users (email, password_hash, created_at) VALUES (?, ?, ?)", email, passwordHash,
                Timestamp.from(Instant.now()));
        return findByEmail(email).orElseThrow().id();
    }

    UserDetails loadUser(String email) {
        return findByEmail(email).map(AccountUser::new)
                .orElseThrow(() -> new UsernameNotFoundException("No account"));
    }
}
