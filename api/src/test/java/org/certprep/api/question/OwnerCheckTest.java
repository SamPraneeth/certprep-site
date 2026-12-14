package org.certprep.api.question;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.certprep.api.content.ContentLoader;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/**
 * Every question starts "not owner-checked". The site owner marks one as checked by listing it in
 * content/owner-checks.json (tools/owner-check.mjs edits that file); the loader copies the list into MySQL.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class OwnerCheckTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MockMvc mvc;

    @Value("${certprep.content.dir}")
    String contentDir;

    private int count(String sql) {
        return jdbc.queryForObject(sql, Integer.class);
    }

    @Test
    void everyQuestionStartsNotOwnerChecked() {
        assertThat(count("SELECT COUNT(*) FROM questions WHERE active")).isEqualTo(261);
        assertThat(count("SELECT COUNT(*) FROM questions WHERE owner_checked")).isZero();
    }

    @Test
    @Transactional
    void aQuestionListedInTheOwnerChecksFileIsMarkedWithItsDate(@TempDir Path tmp) throws Exception {
        load(tmp, "{\"checked\": [{\"id\": \"ccaof-medium-01\", \"on\": \"2026-12-20\"}]}");
        assertThat(jdbc.queryForMap("SELECT owner_checked, owner_checked_on FROM questions WHERE id = 'ccaof-medium-01'"))
                .containsEntry("owner_checked", true)
                .containsEntry("owner_checked_on", java.sql.Date.valueOf("2026-12-20"));
        assertThat(count("SELECT COUNT(*) FROM questions WHERE owner_checked")).isEqualTo(1);
    }

    @Test
    @Transactional
    void takingAQuestionOffTheListClearsItsCheck(@TempDir Path tmp) throws Exception {
        load(tmp, "{\"checked\": [{\"id\": \"ccaof-medium-01\", \"on\": \"2026-12-20\"}]}");
        load(tmp, "{\"checked\": []}");
        assertThat(count("SELECT COUNT(*) FROM questions WHERE owner_checked OR owner_checked_on IS NOT NULL")).isZero();
    }

    @Test
    @Transactional
    void anOwnerCheckForAQuestionNotShownStopsTheLoad(@TempDir Path tmp) throws Exception {
        assertThatThrownBy(() -> load(tmp, "{\"checked\": [{\"id\": \"no-such-question\", \"on\": \"2026-12-20\"}]}"))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("no-such-question");
    }

    @Test
    void questionsSayWhetherTheyAreOwnerChecked() throws Exception {
        mvc.perform(get("/api/exams/ccao-f/questions?domain=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[*].ownerChecked", everyItem(is(false))));
        mvc.perform(get("/api/exams/ccao-f/sets/t1/questions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.set.ownerCheckedCount").value(0))
                .andExpect(jsonPath("$.questions[*].ownerChecked", everyItem(is(false))));
    }

    @Test
    void eachMockSaysHowManyOfItsQuestionsAreOwnerChecked() throws Exception {
        mvc.perform(get("/api/exams/ccao-f"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sets[?(@.id == 'full1')].questionCount").value(70))
                .andExpect(jsonPath("$.sets[0].ownerCheckedCount").value(0))
                .andExpect(jsonPath("$.sets[*].ownerCheckedCount", everyItem(is(0))));
    }

    @Test
    @Transactional
    void aMockCountsItsOwnerCheckedQuestions() throws Exception {
        String inFull1 = jdbc.queryForObject("SELECT question_id FROM question_set_questions "
                + "WHERE exam_id = 'ccao-f' AND set_id = 'full1' AND sort_order = 0", String.class);
        jdbc.update("UPDATE questions SET owner_checked = TRUE WHERE id = ?", inFull1);
        mvc.perform(get("/api/exams/ccao-f"))
                .andExpect(jsonPath("$.sets[?(@.id == 'full1')].ownerCheckedCount").value(1));
    }

    @Test
    @Transactional
    void aResultShowsEachQuestionsCurrentOwnerCheck() throws Exception {
        String id = jdbc.queryForObject("SELECT id FROM questions WHERE exam_id = 'clf-c02' AND domain_id = '2' "
                + "ORDER BY id LIMIT 1", String.class);
        String right = jdbc.queryForObject("SELECT id FROM choices WHERE question_id = ? AND is_correct AND active",
                String.class, id);
        String body = mvc.perform(post("/api/attempts").contentType(MediaType.APPLICATION_JSON).content(
                        "{\"examId\":\"clf-c02\",\"mode\":\"practice\",\"domainId\":\"2\",\"seconds\":30,"
                        + "\"answers\":[{\"questionId\":\"" + id + "\",\"choiceIds\":[\"" + right + "\"],\"flagged\":false}]}"))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        int attemptId = com.jayway.jsonpath.JsonPath.read(body, "$.id");
        mvc.perform(get("/api/attempts/" + attemptId)).andExpect(jsonPath("$.answers[0].ownerChecked").value(false));
        jdbc.update("UPDATE questions SET owner_checked = TRUE WHERE id = ?", id);
        mvc.perform(get("/api/attempts/" + attemptId)).andExpect(jsonPath("$.answers[0].ownerChecked").value(true));
    }

    private void load(Path tmp, String ownerChecks) throws Exception {
        Path content = Path.of(contentDir).toAbsolutePath().normalize();
        if (!Files.exists(tmp.resolve("catalog.json"))) {
            try (var files = Files.walk(content)) {
                for (Path f : files.toList()) {
                    Path target = tmp.resolve(content.relativize(f).toString());
                    if (Files.isDirectory(f)) {
                        Files.createDirectories(target);
                    } else {
                        Files.copy(f, target);
                    }
                }
            }
        }
        Files.writeString(tmp.resolve("owner-checks.json"), ownerChecks);
        new ContentLoader(jdbc, tmp.toString()).load();
    }
}
