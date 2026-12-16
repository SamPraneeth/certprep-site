package org.certprep.api.auth;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.cookie;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/** Signed out, only the home page's exam list, health and the sign-in calls answer; the rest is 401. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SignInRequiredTest {

    @Autowired
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @ParameterizedTest
    @ValueSource(strings = {"/api/exams/ccao-f", "/api/exams/ccao-f/questions", "/api/exams/ccao-f/sets/t1/questions",
            "/api/exams/ccao-f/domains/d1/practice", "/api/attempts", "/api/attempts/1", "/api/exam-day",
            "/api/no-such-path"})
    void everyOtherGetNeedsASignIn(String url) throws Exception {
        mvc.perform(get(url))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("sign-in-needed"));
    }

    @Test
    void checkingAnAnswerNeedsASignIn() throws Exception {
        String questionId = jdbc.queryForList("SELECT id FROM questions", String.class).get(0);
        mvc.perform(post("/api/questions/" + questionId + "/check").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"choiceIds\":[]}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("sign-in-needed"));
    }

    @Test
    void savingAnAttemptNeedsASignIn() throws Exception {
        mvc.perform(post("/api/attempts").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"examId\":\"ccao-f\",\"mode\":\"exam\",\"setId\":\"t1\",\"seconds\":60,\"answers\":[]}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("sign-in-needed"))
                .andExpect(cookie().doesNotExist("certprep_guest"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"/api/health", "/api/exams", "/api/auth/me"})
    void theHomePageAndSignInCallsStayOpen(String url) throws Exception {
        mvc.perform(get(url)).andExpect(status().isOk());
    }

    @Test
    void meSignedOutHasNoOwnerAndSetsNoGuestCookie() throws Exception {
        mvc.perform(get("/api/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.signedIn").value(false))
                .andExpect(jsonPath("$.owner").doesNotExist())
                .andExpect(jsonPath("$.guestResults").doesNotExist())
                .andExpect(cookie().doesNotExist("certprep_guest"));
    }
}
