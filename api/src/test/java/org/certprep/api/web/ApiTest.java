package org.certprep.api.web;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.lessThanOrEqualTo;
import static org.hamcrest.Matchers.notNullValue;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.certprep.api.auth.TestAccounts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class ApiTest {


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

    private List<String> rightChoices(String questionId) {
        return jdbc.queryForList("SELECT id FROM choices WHERE question_id = ? AND is_correct AND active",
                String.class, questionId);
    }

    private String aWrongChoice(String questionId) {
        return jdbc.queryForList("SELECT id FROM choices WHERE question_id = ? AND NOT is_correct AND active",
                String.class, questionId).get(0);
    }

    private String postJson(String url, Object body, int expectedStatus) throws Exception {
        return mvc.perform(post(url).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body)))
                .andExpect(status().is(expectedStatus))
                .andReturn().getResponse().getContentAsString();
    }

    private static Map<String, Object> answer(String questionId, List<String> choiceIds) {
        Map<String, Object> a = new LinkedHashMap<>();
        a.put("questionId", questionId);
        a.put("choiceIds", choiceIds);
        a.put("flagged", false);
        return a;
    }

    // ---------- exams ----------

    @Test
    void listsBothExamsWithTheClaudeEligibilityBannerAndNoClaudeQuestionCount() throws Exception {
        mvc.perform(get("/api/exams"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(2)))
                .andExpect(jsonPath("$[0].id").value("ccao-f"))
                .andExpect(jsonPath("$[0].version").value("1.1"))
                .andExpect(jsonPath("$[0].questionCount").doesNotExist())
                .andExpect(jsonPath("$[0].questionCountNote", startsWith("Not stated")))
                .andExpect(jsonPath("$[0].eligibility.text", startsWith("Only people who work at organizations in the Claude Partner Network")))
                .andExpect(jsonPath("$[0].eligibility.notEligibleUrl").value("https://academy.claude.com/"))
                .andExpect(jsonPath("$[0].retiresNote", notNullValue()))
                .andExpect(jsonPath("$[1].id").value("clf-c02"))
                .andExpect(jsonPath("$[1].questionCount").value(65))
                .andExpect(jsonPath("$[1].eligibility").doesNotExist());
    }

    @Test
    void examDetailHasDomainsTasksSetsAndSources() throws Exception {
        mvc.perform(get("/api/exams/ccao-f"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.domains", hasSize(6)))
                .andExpect(jsonPath("$.domains[0].tasks[0].id").value("1.1"))
                .andExpect(jsonPath("$.sets[0].id").value("full1"))
                .andExpect(jsonPath("$.sets[0].questionCount").value(70))
                .andExpect(jsonPath("$.sources[0].label", startsWith("CCAO-F exam guide")))
                .andExpect(jsonPath("$.sources[?(@.role == 'eligibility')].url", everyItem(startsWith("https://"))));
    }

    @Test
    void unknownExamIs404() throws Exception {
        mvc.perform(get("/api/exams/nope")).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message", notNullValue()));
    }

    // ---------- questions ----------

    @Test
    void setQuestionsComeWithLabelsButWithoutAnswers() throws Exception {
        mvc.perform(get("/api/exams/ccao-f/sets/full1/questions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.set.minutes").value(120))
                .andExpect(jsonPath("$.questions", hasSize(70)))
                .andExpect(jsonPath("$.questions[*].label.id", everyItem(notNullValue())))
                .andExpect(jsonPath("$.questions[0].choices[0].id", notNullValue()))
                .andExpect(jsonPath("$.questions[0].choices[0].correct").doesNotExist())
                .andExpect(jsonPath("$.questions[0].correctChoiceIds").doesNotExist())
                .andExpect(jsonPath("$.questions[0].explanation").doesNotExist());
    }

    @Test
    void multipleResponseQuestionsSayHowManyToSelect() throws Exception {
        String id = jdbc.queryForObject("SELECT question_id FROM choices WHERE is_correct GROUP BY question_id "
                + "HAVING COUNT(*) = 2 ORDER BY question_id LIMIT 1", String.class);
        String domain = jdbc.queryForObject("SELECT domain_id FROM questions WHERE id = ?", String.class, id);
        String body = mvc.perform(get("/api/exams/ccao-f/questions").param("domain", domain))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<Integer> counts = JsonPath.read(body, "$[?(@.id == '" + id + "')].selectCount");
        assertThat(counts).containsExactly(2);
    }

    @Test
    void questionsCanBeFilteredByDomain() throws Exception {
        mvc.perform(get("/api/exams/ccao-f/questions").param("domain", "2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].domainId", everyItem(is("2"))));
    }

    @Test
    void practiceGivesUpToTheRequestedNumberFromOneDomain() throws Exception {
        mvc.perform(get("/api/exams/clf-c02/domains/3/practice").param("count", "3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(lessThanOrEqualTo(3))))
                .andExpect(jsonPath("$[*].domainId", everyItem(is("3"))));
        mvc.perform(get("/api/exams/clf-c02/domains/3/practice").param("count", "500"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/exams/clf-c02/domains/9/practice")).andExpect(status().isNotFound());
    }

    @Test
    @Transactional
    void checkingIgnoresAnswersTakenOutOfTheBank() throws Exception {
        String id = jdbc.queryForObject("SELECT id FROM questions WHERE label_id = 'sourced' ORDER BY id LIMIT 1",
                String.class);
        // An old right answer whose text was edited stays in the table as inactive.
        jdbc.update("INSERT INTO choices (id, question_id, body, is_correct, active, sort_order) "
                + "VALUES ('0000000000000old', ?, 'old wording', TRUE, FALSE, 99)", id);
        String body = postJson("/api/questions/" + id + "/check", Map.of("choiceIds", rightChoices(id)), 200);
        assertThat((Boolean) JsonPath.read(body, "$.correct")).isTrue();
        assertThat((List<String>) JsonPath.read(body, "$.correctChoiceIds")).doesNotContain("0000000000000old");
        postJson("/api/questions/" + id + "/check", Map.of("choiceIds", List.of("0000000000000old")), 400);
    }

    @Test
    void checkingRejectsAnOversizedAnswer() throws Exception {
        String id = jdbc.queryForObject("SELECT id FROM questions ORDER BY id LIMIT 1", String.class);
        postJson("/api/questions/" + id + "/check", Map.of("choiceIds", java.util.Collections.nCopies(9, "x")), 400);
    }

    @Test
    void invalidRequestsDoNotEchoInternalErrors() throws Exception {
        String body = mvc.perform(post("/api/attempts").with(csrf()).contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest()).andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("Exception").doesNotContain("jackson");
    }

    @Test
    void checkingASourcedQuestionShowsSupportedBy() throws Exception {
        String id = "ccaof-easy-01";
        String body = postJson("/api/questions/" + id + "/check", Map.of("choiceIds", rightChoices(id)), 200);
        assertThat((Boolean) JsonPath.read(body, "$.correct")).isTrue();
        assertThat((String) JsonPath.read(body, "$.label.id")).isEqualTo("sourced");
        assertThat((String) JsonPath.read(body, "$.evidenceHeading")).isEqualTo("Supported by");
        assertThat((String) JsonPath.read(body, "$.explanation")).isNotBlank();
        assertThat((String) JsonPath.read(body, "$.source.label")).startsWith("CCAO-F exam guide");
    }

    @Test
    void checkingAnAiGeneratedQuestionShowsBackgroundAndTheRightAnswer() throws Exception {
        String id = jdbc.queryForObject("SELECT id FROM questions WHERE label_id = 'ai-generated' ORDER BY id LIMIT 1",
                String.class);
        String body = postJson("/api/questions/" + id + "/check", Map.of("choiceIds", List.of(aWrongChoice(id))), 200);
        assertThat((Boolean) JsonPath.read(body, "$.correct")).isFalse();
        assertThat((String) JsonPath.read(body, "$.evidenceHeading")).isEqualTo("Background");
        List<String> correct = JsonPath.read(body, "$.correctChoiceIds");
        assertThat(correct).containsExactlyInAnyOrderElementsOf(rightChoices(id));
    }

    // ---------- attempts ----------

    @Test
    void finishingAnExamScoresItAndSavesTheAttempt() throws Exception {
        String setBody = mvc.perform(get("/api/exams/ccao-f/sets/t1/questions"))
                .andReturn().getResponse().getContentAsString();
        List<String> ids = JsonPath.read(setBody, "$.questions[*].id");
        assertThat(ids).hasSize(14);

        List<Map<String, Object>> answers = new ArrayList<>();
        answers.add(answer(ids.get(0), rightChoices(ids.get(0))));
        answers.add(answer(ids.get(1), List.of(aWrongChoice(ids.get(1)))));
        // the other 12 are left unanswered

        Map<String, Object> request = new LinkedHashMap<>();
        request.put("examId", "ccao-f");
        request.put("mode", "exam");
        request.put("setId", "t1");
        request.put("seconds", 600);
        request.put("timeUp", false);
        request.put("answers", answers);

        String created = mvc.perform(post("/api/attempts").with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(json.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(header().string("Location", startsWith("/api/attempts/")))
                .andExpect(jsonPath("$.correct").value(1))
                .andExpect(jsonPath("$.total").value(14))
                .andExpect(jsonPath("$.percent").value(7))
                .andExpect(jsonPath("$.setName").value("Test 1"))
                .andExpect(jsonPath("$.domains[0].name", notNullValue()))
                .andExpect(jsonPath("$.answers", hasSize(14)))
                .andExpect(jsonPath("$.answers[0].correct").value(true))
                .andExpect(jsonPath("$.answers[0].label.title", notNullValue()))
                .andExpect(jsonPath("$.answers[0].evidenceHeading", notNullValue()))
                .andExpect(jsonPath("$.answers[2].chosenChoiceIds", hasSize(0)))
                .andReturn().getResponse().getContentAsString();

        Number id = JsonPath.read(created, "$.id");
        Map<String, Object> row = jdbc.queryForMap("SELECT * FROM attempts WHERE id = ?", id.longValue());
        assertThat(row.get("correct")).isEqualTo(1);
        assertThat(row.get("total")).isEqualTo(14);
        assertThat(row.get("exam_version")).isEqualTo("1.1");
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM attempt_answers WHERE attempt_id = ?", Integer.class,
                id.longValue())).isEqualTo(14);
        int domainTotal = jdbc.queryForObject("SELECT SUM(total) FROM attempt_domains WHERE attempt_id = ?",
                Integer.class, id.longValue());
        assertThat(domainTotal).isEqualTo(14);

        mvc.perform(get("/api/attempts/" + id))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.correct").value(1))
                .andExpect(jsonPath("$.answers[0].questionId").value(ids.get(0)));
        mvc.perform(get("/api/attempts").param("examId", "ccao-f"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].id").value(id.intValue()));
    }

    @Test
    void finishingAPracticeQuizScoresOnlyTheQuestionsAnswered() throws Exception {
        List<String> ids = jdbc.queryForList(
                "SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '2' ORDER BY id LIMIT 2",
                String.class);
        Map<String, Object> request = new LinkedHashMap<>();
        request.put("examId", "clf-c02");
        request.put("mode", "practice");
        request.put("domainId", "2");
        request.put("seconds", 90);
        request.put("answers", List.of(answer(ids.get(0), rightChoices(ids.get(0))),
                answer(ids.get(1), rightChoices(ids.get(1)))));
        String body = postJson("/api/attempts", request, 201);
        assertThat((Integer) JsonPath.read(body, "$.total")).isEqualTo(2);
        assertThat((Integer) JsonPath.read(body, "$.percent")).isEqualTo(100);
        assertThat((String) JsonPath.read(body, "$.domainName")).isEqualTo("Security and compliance");
    }

    @Test
    void rejectsAnswersThatDontBelong() throws Exception {
        String claudeQuestion = "ccaof-easy-01";
        String awsQuestion = jdbc.queryForObject("SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '1' "
                + "ORDER BY id LIMIT 1", String.class);

        Map<String, Object> notInSet = new LinkedHashMap<>(Map.of("examId", "ccao-f", "mode", "exam", "setId", "t1",
                "seconds", 10, "answers", List.of(answer(claudeQuestion, rightChoices(claudeQuestion)))));
        postJson("/api/attempts", notInSet, 400);

        Map<String, Object> foreignChoice = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "practice",
                "domainId", "1", "seconds", 10, "answers", List.of(answer(awsQuestion, rightChoices(claudeQuestion)))));
        postJson("/api/attempts", foreignChoice, 400);

        Map<String, Object> wrongDomain = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "practice",
                "domainId", "2", "seconds", 10, "answers", List.of(answer(awsQuestion, rightChoices(awsQuestion)))));
        postJson("/api/attempts", wrongDomain, 400);

        Map<String, Object> empty = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "practice",
                "domainId", "1", "seconds", 10, "answers", List.of()));
        postJson("/api/attempts", empty, 400);

        Map<String, Object> badMode = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "cheat",
                "seconds", 10, "answers", List.of()));
        postJson("/api/attempts", badMode, 400);

        Map<String, Object> unknownExam = new LinkedHashMap<>(Map.of("examId", "nope", "mode", "exam", "setId", "t1",
                "seconds", 10, "answers", List.of()));
        postJson("/api/attempts", unknownExam, 404);

        mvc.perform(get("/api/attempts/999999")).andExpect(status().isNotFound());
    }

    @Test
    void errorsFromQuestionsThatChangedCarryTheStaleCode() throws Exception {
        String claudeQuestion = "ccaof-easy-01";
        Map<String, Object> notInSet = new LinkedHashMap<>(Map.of("examId", "ccao-f", "mode", "exam", "setId", "t1",
                "seconds", 10, "answers", List.of(answer(claudeQuestion, rightChoices(claudeQuestion)))));
        assertThat((String) JsonPath.read(postJson("/api/attempts", notInSet, 400), "$.code"))
                .isEqualTo("stale-questions");

        String t1Question = jdbc.queryForObject("SELECT id FROM questions WHERE pool = 't1' ORDER BY id LIMIT 1",
                String.class);
        Map<String, Object> editedChoice = new LinkedHashMap<>(Map.of("examId", "ccao-f", "mode", "exam",
                "setId", "t1", "seconds", 10, "answers", List.of(answer(t1Question, List.of("0000000000000old")))));
        assertThat((String) JsonPath.read(postJson("/api/attempts", editedChoice, 400), "$.code"))
                .isEqualTo("stale-questions");

        Map<String, Object> twice = new LinkedHashMap<>(Map.of("examId", "ccao-f", "mode", "exam", "setId", "t1",
                "seconds", 10, "answers", List.of(answer(t1Question, List.of()), answer(t1Question, List.of()))));
        assertThat(postJson("/api/attempts", twice, 400)).doesNotContain("\"code\"");
    }

    @Test
    @Transactional
    void aRetiredExamTakesNoNewAttemptsButKeepsOldResults() throws Exception {
        String q = jdbc.queryForObject("SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '2' "
                + "ORDER BY id LIMIT 1", String.class);
        Map<String, Object> request = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "practice",
                "domainId", "2", "seconds", 10, "answers", List.of(answer(q, rightChoices(q)))));
        Number oldId = JsonPath.read(postJson("/api/attempts", request, 201), "$.id");

        jdbc.update("UPDATE exams SET retires_on = ? WHERE id = 'clf-c02'", java.sql.Date.valueOf(
                java.time.LocalDate.now(java.time.ZoneOffset.UTC)));

        String refused = postJson("/api/attempts", request, 409);
        assertThat((String) JsonPath.read(refused, "$.message")).contains("retired");
        assertThat((String) JsonPath.read(refused, "$.code")).isEqualTo("exam-retired");
        mvc.perform(get("/api/attempts/" + oldId)).andExpect(status().isOk());
    }

    @Test
    @Transactional
    void anExamRetiringLaterStillTakesAttempts() throws Exception {
        String q = jdbc.queryForObject("SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '2' "
                + "ORDER BY id LIMIT 1", String.class);
        jdbc.update("UPDATE exams SET retires_on = ? WHERE id = 'clf-c02'", java.sql.Date.valueOf(
                java.time.LocalDate.now().plusDays(1)));
        Map<String, Object> request = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "practice",
                "domainId", "2", "seconds", 10, "answers", List.of(answer(q, rightChoices(q)))));
        postJson("/api/attempts", request, 201);
    }

    @Test
    @Transactional
    void aRetiredExamServesNoMockOrPracticeQuestionsAndSaysSo() throws Exception {
        jdbc.update("UPDATE exams SET retires_on = ? WHERE id = 'clf-c02'", java.sql.Date.valueOf(
                java.time.LocalDate.now(java.time.ZoneOffset.UTC)));
        mvc.perform(get("/api/exams/clf-c02"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.retired").value(true));
        String set = jdbc.queryForObject("SELECT id FROM question_sets WHERE exam_id = 'clf-c02' ORDER BY id LIMIT 1",
                String.class);
        mvc.perform(get("/api/exams/clf-c02/sets/" + set + "/questions"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("exam-retired"));
        mvc.perform(get("/api/exams/clf-c02/domains/2/practice"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("exam-retired"));
    }

    @Test
    @Transactional
    void anExamRetiringTomorrowIsStillOpen() throws Exception {
        jdbc.update("UPDATE exams SET retires_on = ? WHERE id = 'clf-c02'", java.sql.Date.valueOf(
                java.time.LocalDate.now(java.time.ZoneOffset.UTC).plusDays(1)));
        mvc.perform(get("/api/exams/clf-c02")).andExpect(jsonPath("$.retired").value(false))
                .andExpect(jsonPath("$.active").doesNotExist());
        mvc.perform(get("/api/exams/clf-c02/domains/2/practice")).andExpect(status().isOk());
    }

    @Test
    @Transactional
    void anExamTakenOutOfTheCatalogServesNoQuestionsOrNewAttemptsButKeepsOldResults() throws Exception {
        String q = jdbc.queryForObject("SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '2' "
                + "ORDER BY id LIMIT 1", String.class);
        Map<String, Object> request = new LinkedHashMap<>(Map.of("examId", "clf-c02", "mode", "practice",
                "domainId", "2", "seconds", 10, "answers", List.of(answer(q, rightChoices(q)))));
        Number oldId = JsonPath.read(postJson("/api/attempts", request, 201), "$.id");
        String set = jdbc.queryForObject("SELECT id FROM question_sets WHERE exam_id = 'clf-c02' ORDER BY id LIMIT 1",
                String.class);

        jdbc.update("UPDATE exams SET active = FALSE WHERE id = 'clf-c02'");

        mvc.perform(get("/api/exams/clf-c02")).andExpect(status().isNotFound());
        for (String url : List.of("/api/exams/clf-c02/questions", "/api/exams/clf-c02/sets/" + set + "/questions",
                "/api/exams/clf-c02/domains/2/practice")) {
            mvc.perform(get(url)).andExpect(status().isConflict())
                    .andExpect(jsonPath("$.code").value("exam-retired"))
                    .andExpect(jsonPath("$.message").value(org.hamcrest.Matchers.containsString("no longer offered")));
        }
        String refused = postJson("/api/attempts", request, 409);
        assertThat((String) JsonPath.read(refused, "$.message")).contains("no longer offered");
        mvc.perform(get("/api/attempts/" + oldId)).andExpect(status().isOk());
    }

    @Test
    @Transactional
    void aRetiredExamServesNoPlainQuestionListEither() throws Exception {
        jdbc.update("UPDATE exams SET retires_on = ? WHERE id = 'clf-c02'", java.sql.Date.valueOf(
                java.time.LocalDate.now(java.time.ZoneOffset.UTC)));
        mvc.perform(get("/api/exams/clf-c02/questions")).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("exam-retired"));
    }

    // ---------- exam day ----------

    @Test
    void examDayItemsAllLinkAVendorPolicyAndALastCheckedDate() throws Exception {
        mvc.perform(get("/api/exam-day"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.checklist", hasSize(3)))
                .andExpect(jsonPath("$.checklist[0].section").value("A week before"))
                .andExpect(jsonPath("$.checklist[0].items", hasSize(4)))
                .andExpect(jsonPath("$.endRules", hasSize(9)))
                .andExpect(jsonPath("$.ifItHappens", hasSize(2)))
                .andExpect(jsonPath("$.endRules[*].checkedOn", everyItem(notNullValue())))
                .andExpect(jsonPath("$.endRules[0].sources[0].url", startsWith("https://")));
    }

    @Test
    void examDayCanBeNarrowedToOneExam() throws Exception {
        String body = mvc.perform(get("/api/exam-day").param("examId", "clf-c02"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        List<String> texts = JsonPath.read(body, "$.checklist[*].items[*].text");
        assertThat(texts).isNotEmpty().noneMatch(t -> t.startsWith("Claude exams:"));
    }

    @Test
    void healthReportsTheQuestionCount() throws Exception {
        mvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ok"))
                .andExpect(jsonPath("$.activeQuestions").value(261));
    }
}
