package org.certprep.api.auth;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.is;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import tools.jackson.databind.json.JsonMapper;

/** Accounts: sign-up, sign-in, sign-out and the CSRF rules. Test passwords are made up. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class AuthTest {

    static final String PASSWORD = "correct horse battery";

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();
    private static int counter;

    static String newEmail() {
        return "person" + (++counter) + "-" + System.nanoTime() + "@example.test";
    }

    private MvcResult send(String url, Object body, MockHttpSession session) throws Exception {
        var req = post(url).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
        if (session != null) {
            req.session(session);
        }
        return mvc.perform(req).andReturn();
    }

    private MockHttpSession signUp(String email) throws Exception {
        MvcResult r = send("/api/auth/sign-up", Map.of("email", email, "password", PASSWORD), null);
        assertThat(r.getResponse().getStatus()).isEqualTo(201);
        return (MockHttpSession) r.getRequest().getSession(false);
    }

    @Test
    void signUpSignsInAndMeShowsTheEmail() throws Exception {
        String email = newEmail();
        MockHttpSession session = signUp(email);
        mvc.perform(get("/api/auth/me").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.signedIn", is(true))).andExpect(jsonPath("$.email", is(email)));
    }

    @Test
    void meSaysSignedOutWhenNotSignedIn() throws Exception {
        mvc.perform(get("/api/auth/me")).andExpect(status().isOk()).andExpect(jsonPath("$.signedIn", is(false)))
                .andExpect(jsonPath("$.guestResults").doesNotExist());
    }

    @Test
    void signUpTwiceWithTheSameEmailIs409() throws Exception {
        String email = newEmail();
        signUp(email);
        MvcResult r = send("/api/auth/sign-up", Map.of("email", email.toUpperCase(), "password", PASSWORD), null);
        assertThat(r.getResponse().getStatus()).isEqualTo(409);
    }

    @Test
    void shortOrTooLongPasswordIs400() throws Exception {
        assertThat(send("/api/auth/sign-up", Map.of("email", newEmail(), "password", "123456789"), null)
                .getResponse().getStatus()).isEqualTo(400);
        // 37 two-byte letters = 74 bytes: BCrypt would ignore everything past 72 bytes.
        assertThat(send("/api/auth/sign-up", Map.of("email", newEmail(), "password", "é".repeat(37)), null)
                .getResponse().getStatus()).isEqualTo(400);
        assertThat(send("/api/auth/sign-up", Map.of("email", newEmail(), "password", "é".repeat(36)), null)
                .getResponse().getStatus()).isEqualTo(201);
    }

    @Test
    void badEmailIs400() throws Exception {
        assertThat(send("/api/auth/sign-up", Map.of("email", "not-an-email", "password", PASSWORD), null)
                .getResponse().getStatus()).isEqualTo(400);
    }

    @Test
    void passwordIsStoredAsBcryptNotPlain() throws Exception {
        String email = newEmail();
        signUp(email);
        String hash = jdbc.queryForObject("SELECT password_hash FROM users WHERE email = ?", String.class, email);
        assertThat(hash).startsWith("{bcrypt}$2a$12$").doesNotContain(PASSWORD);
    }

    @Test
    void signInIgnoresCaseAndSpacesInEmail() throws Exception {
        String email = newEmail();
        signUp(email);
        MvcResult r = send("/api/auth/sign-in", Map.of("email", "  " + email.toUpperCase() + " ", "password", PASSWORD),
                null);
        assertThat(r.getResponse().getStatus()).isEqualTo(200);
        mvc.perform(get("/api/auth/me").session((MockHttpSession) r.getRequest().getSession(false)))
                .andExpect(jsonPath("$.email", is(email)));
    }

    @Test
    void wrongPasswordAndUnknownEmailGiveTheSameMessage() throws Exception {
        String email = newEmail();
        signUp(email);
        MvcResult wrong = send("/api/auth/sign-in", Map.of("email", email, "password", "not the password"), null);
        MvcResult unknown = send("/api/auth/sign-in", Map.of("email", newEmail(), "password", PASSWORD), null);
        assertThat(wrong.getResponse().getStatus()).isEqualTo(401);
        assertThat(unknown.getResponse().getStatus()).isEqualTo(401);
        assertThat(wrong.getResponse().getContentAsString()).contains("Email or password is wrong.")
                .isEqualTo(unknown.getResponse().getContentAsString());
    }

    @Test
    void overlongPasswordAtSignInIsJustWrong() throws Exception {
        MvcResult r = send("/api/auth/sign-in", Map.of("email", newEmail(), "password", "x".repeat(200)), null);
        assertThat(r.getResponse().getStatus()).isEqualTo(401);
        assertThat(r.getResponse().getContentAsString()).contains("Email or password is wrong.");
    }

    @Test
    void signOutEndsTheSession() throws Exception {
        MockHttpSession session = signUp(newEmail());
        assertThat(send("/api/auth/sign-out", Map.of(), session).getResponse().getStatus()).isEqualTo(204);
        assertThat(session.isInvalid()).isTrue();
        mvc.perform(get("/api/auth/me")).andExpect(jsonPath("$.signedIn", is(false)));
    }

    @Test
    void signOutWhenNotSignedInIs204() throws Exception {
        assertThat(send("/api/auth/sign-out", Map.of(), null).getResponse().getStatus()).isEqualTo(204);
    }

    @Test
    void postWithoutCsrfIs403() throws Exception {
        mvc.perform(post("/api/auth/sign-in").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", newEmail(), "password", PASSWORD))))
                .andExpect(status().isForbidden());
    }

    @Test
    void signedInSessionIsNotGivenToABasicAuthHeader() throws Exception {
        String email = newEmail();
        signUp(email);
        String basic = java.util.Base64.getEncoder().encodeToString((email + ":" + PASSWORD).getBytes());
        mvc.perform(get("/api/auth/me").header("Authorization", "Basic " + basic))
                .andExpect(jsonPath("$.signedIn", is(false)));
    }

    @Test
    void anEmailTypedWithAComposedOrDecomposedAccentIsTheSameAccount() throws Exception {
        long n = System.nanoTime();
        String decomposed = "jose\u0301" + n + "@example.test"; // e + combining acute, as some keyboards send it
        String composed = "jos\u00e9" + n + "@example.test";
        signUp(decomposed);
        assertThat(jdbc.queryForObject("SELECT email FROM users WHERE email LIKE ?", String.class,
                "jos%" + n + "@example.test")).as("stored as NFC").isEqualTo(composed);
        assertThat(send("/api/auth/sign-in", Map.of("email", composed, "password", PASSWORD), null)
                .getResponse().getStatus()).isEqualTo(200);
        assertThat(send("/api/auth/sign-up", Map.of("email", composed, "password", PASSWORD), null)
                .getResponse().getStatus()).isEqualTo(409);
    }
}
