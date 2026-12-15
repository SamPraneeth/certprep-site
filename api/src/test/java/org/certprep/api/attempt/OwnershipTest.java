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

/** Each attempt belongs to an account or a guest browser, and callers see only their own. */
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

    /** One browser: its session (if signed in) and its guest cookie (if any). */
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

        long takeExam() throws Exception {
            MockHttpServletResponse r = postJson("/api/attempts", Map.of("examId", "ccao-f", "mode", "exam",
                    "setId", "t1", "seconds", 60, "answers", List.of()));
            assertThat(r.getStatus()).isEqualTo(201);
            return ((Number) JsonPath.read(r.getContentAsString(), "$.id")).longValue();
        }

        List<Integer> listed() throws Exception {
            return JsonPath.read(run(get("/api/attempts")).getContentAsString(), "$[*].id");
        }

        int open(long id) throws Exception {
            return run(get("/api/attempts/" + id)).getStatus();
        }

        String signUp(boolean move) throws Exception {
            String email = "owner" + (++counter) + "-" + System.nanoTime() + "@example.test";
            MockHttpServletResponse r = postJson("/api/auth/sign-up",
                    Map.of("email", email, "password", PASSWORD, "moveGuestResults", move));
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

    @Test
    void attemptMeantForAnAccountIsRefusedWhenTheSessionHasEnded() throws Exception {
        Browser b = new Browser();
        b.signUp(false);
        b.session = new MockHttpSession(); // the API restarted or the session timed out
        MockHttpServletResponse r = b.postJson("/api/attempts", Map.of("examId", "ccao-f", "mode", "exam",
                "setId", "t1", "seconds", 60, "answers", List.of(), "forAccount", true));
        assertThat(r.getStatus()).isEqualTo(401);
        assertThat((String) JsonPath.read(r.getContentAsString(), "$.code")).isEqualTo("signed-out");
        assertThat(b.guest).as("nothing saved, so no guest cookie").isNull();
        assertThat(b.listed()).isEmpty();
    }

    @Test
    void attemptMeantForAnAccountSavesWhileSignedIn() throws Exception {
        Browser b = new Browser();
        b.signUp(false);
        MockHttpServletResponse r = b.postJson("/api/attempts", Map.of("examId", "ccao-f", "mode", "exam",
                "setId", "t1", "seconds", 60, "answers", List.of(), "forAccount", true));
        assertThat(r.getStatus()).isEqualTo(201);
    }

    @Test
    void guestAttemptSetsHttpOnlyGuestCookie() throws Exception {
        Browser b = new Browser();
        long id = b.takeExam();
        assertThat(b.guest).isNotNull();
        assertThat(b.guest.isHttpOnly()).isTrue();
        assertThat(b.guest.getPath()).isEqualTo("/api");
        assertThat(((org.springframework.mock.web.MockCookie) b.guest).getSameSite()).isEqualTo("Lax");
        String key = jdbc.queryForObject("SELECT guest_key FROM attempts WHERE id = ?", String.class, id);
        assertThat(key).hasSize(64).isNotEqualTo(b.guest.getValue());
        assertThat(jdbc.queryForObject("SELECT user_id FROM attempts WHERE id = ?", Long.class, id)).isNull();
    }

    @Test
    void guestSeesOwnAttemptsOnly() throws Exception {
        Browser one = new Browser();
        Browser two = new Browser();
        long mine = one.takeExam();
        long theirs = two.takeExam();
        assertThat(one.listed()).contains((int) mine).doesNotContain((int) theirs);
        assertThat(one.open(mine)).isEqualTo(200);
        assertThat(one.open(theirs)).isEqualTo(404);
        assertThat(new Browser().listed()).isEmpty();
    }

    @Test
    void accountSeesOnlyItsOwnAttempts() throws Exception {
        Browser a = new Browser();
        a.signUp(false);
        long aAttempt = a.takeExam();
        Browser b = new Browser();
        b.signUp(false);
        long bAttempt = b.takeExam();
        Browser guest = new Browser();
        long guestAttempt = guest.takeExam();

        assertThat(a.listed()).containsExactly((int) aAttempt);
        assertThat(b.listed()).containsExactly((int) bAttempt);
        assertThat(a.open(bAttempt)).isEqualTo(404);
        assertThat(a.open(guestAttempt)).isEqualTo(404);
        assertThat(guest.open(aAttempt)).isEqualTo(404);
        assertThat(jdbc.queryForObject("SELECT guest_key FROM attempts WHERE id = ?", String.class, aAttempt)).isNull();
    }

    @Test
    void sameBrowserSwitchingAccountsSeesOnlyTheSignedInOne() throws Exception {
        Browser shared = new Browser();
        String a = email(shared.signUp(false));
        long aAttempt = shared.takeExam();
        shared.signOut();
        String b = email(shared.signUp(false));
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
        long id = b.takeExam();
        List<Integer> forExam = JsonPath.read(b.run(get("/api/attempts").param("examId", "ccao-f"))
                .getContentAsString(), "$[*].id");
        List<Integer> other = JsonPath.read(b.run(get("/api/attempts").param("examId", "clf-c02"))
                .getContentAsString(), "$[*].id");
        assertThat(forExam).containsExactly((int) id);
        assertThat(other).isEmpty();
    }

    @Test
    void legacyAttemptStillOpensButIsNotListed() throws Exception {
        Browser maker = new Browser();
        long id = maker.takeExam();
        jdbc.update("UPDATE attempts SET guest_key = NULL, user_id = NULL WHERE id = ?", id);
        Browser stranger = new Browser();
        stranger.signUp(false);
        assertThat(stranger.open(id)).isEqualTo(200);
        assertThat(new Browser().open(id)).isEqualTo(200);
        assertThat(stranger.listed()).doesNotContain((int) id);
        assertThat(maker.listed()).doesNotContain((int) id);
    }

    @Test
    void signOutReturnsToGuestResults() throws Exception {
        Browser b = new Browser();
        long asGuest = b.takeExam();
        b.signUp(false);
        long asAccount = b.takeExam();
        assertThat(b.listed()).containsExactly((int) asAccount);
        b.signOut();
        assertThat(b.listed()).containsExactly((int) asGuest);
        assertThat(b.open(asAccount)).isEqualTo(404);
    }

    @Test
    void meCountsGuestResults() throws Exception {
        Browser b = new Browser();
        b.takeExam();
        b.takeExam();
        assertThat((Integer) JsonPath.read(b.me(), "$.guestResults")).isEqualTo(2);
    }

    @Test
    void signUpWithMoveTakesGuestResults() throws Exception {
        Browser b = new Browser();
        long first = b.takeExam();
        long second = b.takeExam();
        String me = b.signUp(true);
        assertThat((Integer) JsonPath.read(me, "$.moved")).isEqualTo(2);
        assertThat(b.guest).as("guest cookie cleared").isNull();
        assertThat(b.listed()).containsExactlyInAnyOrder((int) first, (int) second);
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM attempts WHERE id IN (?, ?) AND guest_key IS NULL",
                Integer.class, first, second)).isEqualTo(2);
        b.signOut();
        assertThat(b.listed()).isEmpty();
    }

    @Test
    void signUpWithoutMoveLeavesThem() throws Exception {
        Browser b = new Browser();
        long asGuest = b.takeExam();
        String me = b.signUp(false);
        assertThat((Integer) JsonPath.read(me, "$.moved")).isZero();
        assertThat(b.listed()).isEmpty();
        b.signOut();
        assertThat(b.listed()).containsExactly((int) asGuest);
    }

    @Test
    void signInNeverMovesGuestResults() throws Exception {
        Browser account = new Browser();
        String email = email(account.signUp(false));
        Browser b = new Browser();
        long asGuest = b.takeExam();
        b.signIn(email);
        assertThat(b.listed()).doesNotContain((int) asGuest);
        assertThat(jdbc.queryForObject("SELECT user_id FROM attempts WHERE id = ?", Long.class, asGuest)).isNull();
    }

    @Test
    void moveWithNoGuestCookieMovesNothing() throws Exception {
        Browser b = new Browser();
        String me = b.signUp(true);
        assertThat((Integer) JsonPath.read(me, "$.moved")).isZero();
    }

    @Test
    void forgedGuestCookieSeesNothing() throws Exception {
        Browser real = new Browser();
        long id = real.takeExam();
        Browser forger = new Browser();
        forger.guest = new Cookie(GUEST, "not-a-real-token");
        assertThat(forger.listed()).isEmpty();
        assertThat(forger.open(id)).isEqualTo(404);
        // The stored hash itself doesn't work as a cookie either.
        forger.guest = new Cookie(GUEST, jdbc.queryForObject("SELECT guest_key FROM attempts WHERE id = ?",
                String.class, id));
        assertThat(forger.open(id)).isEqualTo(404);
    }

    @Test
    void meGivesEachGuestBrowserAStableOwnerOfItsOwn() throws Exception {
        Browser one = new Browser();
        String first = JsonPath.read(one.me(), "$.owner");
        assertThat(one.guest).as("guest cookie set by me").isNotNull();
        assertThat(first).startsWith("guest:");
        assertThat((String) JsonPath.read(one.me(), "$.owner")).isEqualTo(first);
        long id = one.takeExam();
        assertThat((String) JsonPath.read(one.me(), "$.owner")).as("same browser after saving").isEqualTo(first);
        assertThat(one.listed()).containsExactly((int) id);

        Browser two = new Browser();
        assertThat((String) JsonPath.read(two.me(), "$.owner")).startsWith("guest:").isNotEqualTo(first);
    }

    @Test
    void meGivesASignedInAccountItsOwnOwner() throws Exception {
        Browser b = new Browser();
        String guest = JsonPath.read(b.me(), "$.owner");
        b.signUp(false);
        String account = JsonPath.read(b.me(), "$.owner");
        assertThat(account).startsWith("user:").isNotEqualTo(guest);
        b.signOut();
        assertThat((String) JsonPath.read(b.me(), "$.owner")).isEqualTo(guest);
    }
}
