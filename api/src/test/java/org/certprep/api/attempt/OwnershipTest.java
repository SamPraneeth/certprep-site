package org.certprep.api.attempt;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Each attempt belongs to an account, callers see only their own, and nothing works signed out. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OwnershipTest {

    static final String PASSWORD = "correct horse battery";
    static final String GUEST = "certprep_guest";

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();
    private static int counter;

    /** One browser: its session (if signed in) and any guest cookie the API sets (it should set none). */
    final class Browser {
        MockHttpSession session;
        Cookie guest;

        MockHttpServletResponse run(MockHttpServletRequestBuilder req) throws Exception {
            if (session != null) {
                req.session(session);
            }
            if (guest != null) {
                req.cookie(guest);
            }
            var result = mvc.perform(req).andReturn();
            Cookie set = result.getResponse().getCookie(GUEST);
            if (set != null) {
                guest = set.getMaxAge() == 0 ? null : set;
            }
            if (result.getRequest().getSession(false) instanceof MockHttpSession s && !s.isInvalid()) {
                session = s;
            }
            return result.getResponse();
        }

        MockHttpServletResponse postJson(String url, Object body) throws Exception {
            return run(post(url).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(body)));
        }

        MockHttpServletResponse save() throws Exception {
            return postJson("/api/attempts", Map.of("examId", "ccao-f", "mode", "exam", "setId", "t1", "seconds", 60,
                    "answers", List.of()));
        }

        long takeExam() throws Exception {
            MockHttpServletResponse r = save();
            assertThat(r.getStatus()).isEqualTo(201);
            return ((Number) JsonPath.read(r.getContentAsString(), "$.id")).longValue();
        }

        List<Integer> listed() throws Exception {
            MockHttpServletResponse r = run(get("/api/attempts"));
            assertThat(r.getStatus()).isEqualTo(200);
            return JsonPath.read(r.getContentAsString(), "$[*].id");
        }

        int open(long id) throws Exception {
            return run(get("/api/attempts/" + id)).getStatus();
        }

        String signUp() throws Exception {
            String email = "owner" + (++counter) + "-" + System.nanoTime() + "@example.test";
            MockHttpServletResponse r = postJson("/api/auth/sign-up", Map.of("email", email, "password", PASSWORD));
            assertThat(r.getStatus()).isEqualTo(201);
            return r.getContentAsString();
        }

        void signIn(String email) throws Exception {
            assertThat(postJson("/api/auth/sign-in", Map.of("email", email, "password", PASSWORD)).getStatus())
                    .isEqualTo(200);
        }

        void signOut() throws Exception {
            assertThat(postJson("/api/auth/sign-out", Map.of()).getStatus()).isEqualTo(204);
            session = null;
        }

        String me() throws Exception {
            return run(get("/api/auth/me")).getContentAsString();
        }
    }

    private static String email(String meJson) {
        return JsonPath.read(meJson, "$.email");
    }

    private static String sha256(String text) throws Exception {
        return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                .digest(text.getBytes(java.nio.charset.StandardCharsets.US_ASCII)));
    }

    @Test
    void signedOutABrowserCanNeitherSaveNorListNorOpen() throws Exception {
        Browser account = new Browser();
        account.signUp();
        long id = account.takeExam();

        Browser b = new Browser();
        MockHttpServletResponse r = b.save();
        assertThat(r.getStatus()).isEqualTo(401);
        assertThat((String) JsonPath.read(r.getContentAsString(), "$.code")).isEqualTo("sign-in-needed");
        assertThat(b.run(get("/api/attempts")).getStatus()).isEqualTo(401);
        assertThat(b.open(id)).isEqualTo(401);
        assertThat(b.guest).as("no guest cookie any more").isNull();
    }

    @Test
    void anExamSubmittedAfterTheSessionEndedIsRefusedAndNotSaved() throws Exception {
        Browser b = new Browser();
        b.signUp();
        b.session = new MockHttpSession(); // the API restarted or the session timed out
        MockHttpServletResponse r = b.save();
        assertThat(r.getStatus()).isEqualTo(401);
        assertThat((String) JsonPath.read(r.getContentAsString(), "$.code")).isEqualTo("sign-in-needed");
        assertThat(b.guest).isNull();
    }

    @Test
    void anAttemptIsSavedForTheSignedInAccountWithNoGuestKey() throws Exception {
        Browser b = new Browser();
        b.signUp();
        long id = b.takeExam();
        assertThat(jdbc.queryForObject("SELECT user_id FROM attempts WHERE id = ?", Long.class, id)).isNotNull();
        assertThat(jdbc.queryForObject("SELECT guest_key FROM attempts WHERE id = ?", String.class, id)).isNull();
        assertThat(b.guest).isNull();
    }

    @Test
    void accountSeesOnlyItsOwnAttempts() throws Exception {
        Browser a = new Browser();
        a.signUp();
        long aAttempt = a.takeExam();
        Browser b = new Browser();
        b.signUp();
        long bAttempt = b.takeExam();

        assertThat(a.listed()).containsExactly((int) aAttempt);
        assertThat(b.listed()).containsExactly((int) bAttempt);
        assertThat(a.open(bAttempt)).isEqualTo(404);
        assertThat(b.open(aAttempt)).isEqualTo(404);
        assertThat(a.open(aAttempt)).isEqualTo(200);
    }

    @Test
    void sameBrowserSwitchingAccountsSeesOnlyTheSignedInOne() throws Exception {
        Browser shared = new Browser();
        String a = email(shared.signUp());
        long aAttempt = shared.takeExam();
        shared.signOut();
        assertThat(shared.run(get("/api/attempts")).getStatus()).isEqualTo(401);
        String b = email(shared.signUp());
        assertThat(shared.listed()).isEmpty();
        assertThat(shared.open(aAttempt)).isEqualTo(404);
        shared.signOut();
        shared.signIn(a);
        assertThat(shared.listed()).containsExactly((int) aAttempt);
        assertThat(b).isNotEqualTo(a);
    }

    @Test
    void listCanBeFilteredByExam() throws Exception {
        Browser b = new Browser();
        b.signUp();
        long id = b.takeExam();
        List<Integer> forExam = JsonPath.read(b.run(get("/api/attempts").param("examId", "ccao-f"))
                .getContentAsString(), "$[*].id");
        List<Integer> other = JsonPath.read(b.run(get("/api/attempts").param("examId", "clf-c02"))
                .getContentAsString(), "$[*].id");
        assertThat(forExam).containsExactly((int) id);
        assertThat(other).isEmpty();
    }

    @Test
    void legacyAttemptOpensForAnySignedInAccountButIsNotListed() throws Exception {
        Browser maker = new Browser();
        maker.signUp();
        long id = maker.takeExam();
        jdbc.update("UPDATE attempts SET guest_key = NULL, user_id = NULL WHERE id = ?", id);
        Browser stranger = new Browser();
        stranger.signUp();
        assertThat(stranger.open(id)).isEqualTo(200);
        assertThat(stranger.listed()).doesNotContain((int) id);
        assertThat(maker.listed()).doesNotContain((int) id);
        assertThat(new Browser().open(id)).as("signed out").isEqualTo(401);
    }

    @Test
    void anAttemptAnEarlierBuildSavedForAGuestOpensForNoOne() throws Exception {
        Browser maker = new Browser();
        maker.signUp();
        long id = maker.takeExam();
        String token = "a".repeat(43);
        jdbc.update("UPDATE attempts SET user_id = NULL, guest_key = ? WHERE id = ?", sha256(token), id);

        Browser stranger = new Browser();
        stranger.signUp();
        assertThat(stranger.open(id)).isEqualTo(404);
        assertThat(stranger.listed()).doesNotContain((int) id);

        Browser thatGuest = new Browser();
        thatGuest.signUp();
        thatGuest.guest = new Cookie(GUEST, token);
        assertThat(thatGuest.open(id)).as("the old guest cookie proves nothing now").isEqualTo(404);
        assertThat(thatGuest.listed()).doesNotContain((int) id);
    }

    @Test
    void signUpIgnoresAnOldPagesRequestToMoveGuestResults() throws Exception {
        Browser maker = new Browser();
        maker.signUp();
        long guestAttempt = maker.takeExam();
        String token = "b".repeat(43);
        jdbc.update("UPDATE attempts SET user_id = NULL, guest_key = ? WHERE id = ?", sha256(token), guestAttempt);

        Browser b = new Browser();
        b.guest = new Cookie(GUEST, token);
        String email = "owner" + (++counter) + "-" + System.nanoTime() + "@example.test";
        MockHttpServletResponse r = b.postJson("/api/auth/sign-up",
                Map.of("email", email, "password", PASSWORD, "moveGuestResults", true));
        assertThat(r.getStatus()).isEqualTo(201);
        assertThat(r.getContentAsString()).doesNotContain("moved").doesNotContain("guestResults");
        assertThat(r.getCookie(GUEST)).as("the API neither sets nor clears it").isNull();
        assertThat(jdbc.queryForObject("SELECT user_id FROM attempts WHERE id = ?", Long.class, guestAttempt))
                .as("the dev-build guest result stays with no account").isNull();
    }

    @Test
    void meGivesASignedInAccountItsOwnOwnerAndNoneSignedOut() throws Exception {
        Browser b = new Browser();
        assertThat((Object) JsonPath.read(b.me(), "$.owner")).isNull();
        b.signUp();
        String owner = JsonPath.read(b.me(), "$.owner");
        long id = jdbc.queryForObject("SELECT id FROM users WHERE email = ?", Long.class, email(b.me()));
        assertThat(owner).isEqualTo("user:" + id);
        b.signOut();
        assertThat((Object) JsonPath.read(b.me(), "$.owner")).isNull();
        assertThat(b.guest).isNull();
    }
}
