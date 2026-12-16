package org.certprep.api.attempt;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.certprep.api.auth.TestAccounts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Results show each question as it was when the attempt was taken, even after the content changes. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AttemptSnapshotTest {


    @Autowired
    WebApplicationContext context;

    /** Every page but home needs a sign-in, so these tests act as one signed-in account. */
    MockMvc mvc;

    @BeforeEach
    void signIn() {
        mvc = TestAccounts.mvcSignedIn(context, jdbc);
    }

    @Autowired
    JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();

    private String questionId() {
        return jdbc.queryForObject("SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '2' "
                + "ORDER BY id LIMIT 1", String.class);
    }

    private List<String> rightChoices(String questionId) {
        return jdbc.queryForList("SELECT id FROM choices WHERE question_id = ? AND is_correct AND active ORDER BY id",
                String.class, questionId);
    }

    private long takePractice(String questionId) throws Exception {
        Map<String, Object> answer = new LinkedHashMap<>();
        answer.put("questionId", questionId);
        answer.put("choiceIds", rightChoices(questionId));
        answer.put("flagged", false);
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("examId", "clf-c02");
        request.put("mode", "practice");
        request.put("domainId", "2");
        request.put("seconds", 30);
        request.put("answers", List.of(answer));
        String body = mvc.perform(post("/api/attempts").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return ((Number) JsonPath.read(body, "$.id")).longValue();
    }

    private String attempt(long id) throws Exception {
        return mvc.perform(get("/api/attempts/" + id)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
    }

    /** Edits the question the way a content reload would: new wording, a new right answer, no sources. */
    private void editQuestion(String questionId) {
        jdbc.update("UPDATE questions SET stem = 'Edited stem', explanation = 'Edited explanation', "
                + "label_id = 'ai-generated' WHERE id = ?", questionId);
        jdbc.update("UPDATE choices SET active = FALSE WHERE question_id = ? AND is_correct", questionId);
        jdbc.update("UPDATE choices SET body = 'Edited wrong answer' WHERE question_id = ? AND NOT is_correct",
                questionId);
        jdbc.update("INSERT INTO choices (id, question_id, body, is_correct, active, sort_order) "
                + "VALUES ('00000000000new01', ?, 'New right answer', TRUE, TRUE, 99)", questionId);
        jdbc.update("DELETE FROM question_sources WHERE question_id = ?", questionId);
    }

    @Test
    void resultsShowTheQuestionAsItWasShown() throws Exception {
        String q = questionId();
        String before = attempt(takePractice(q));
        long id = ((Number) JsonPath.read(before, "$.id")).longValue();

        editQuestion(q);
        String after = attempt(id);

        for (String path : List.of("$.answers[0].stem", "$.answers[0].explanation", "$.answers[0].label",
                "$.answers[0].source", "$.answers[0].evidenceHeading", "$.answers[0].choices",
                "$.answers[0].correctChoiceIds", "$.answers[0].chosenChoiceIds")) {
            assertThat((Object) JsonPath.read(after, path)).as(path).isEqualTo(JsonPath.read(before, path));
        }
        assertThat((String) JsonPath.read(after, "$.answers[0].label.id")).isEqualTo("sourced");
        assertThat((Boolean) JsonPath.read(after, "$.answers[0].correct")).isTrue();
        assertThat(after).doesNotContain("Edited", "New right answer");
    }

    @Test
    void anAttemptSavedBeforeSnapshotsShowsTheCurrentQuestion() throws Exception {
        String q = questionId();
        long id = takePractice(q);
        jdbc.update("UPDATE attempt_answers SET snapshot = NULL WHERE attempt_id = ?", id);

        editQuestion(q);
        String after = attempt(id);

        assertThat((String) JsonPath.read(after, "$.answers[0].stem")).isEqualTo("Edited stem");
        assertThat((List<String>) JsonPath.read(after, "$.answers[0].correctChoiceIds"))
                .containsExactly("00000000000new01");
        assertThat((Boolean) JsonPath.read(after, "$.answers[0].stillInBank")).isTrue();
    }
}
