package org.certprep.api.content;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.transaction.annotation.Transactional;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.certprep.api.exam.ExamRepository;
import org.certprep.api.web.Views.ExamView;
import org.certprep.api.web.Views.SetView;

@SpringBootTest
@ActiveProfiles("test")
class ContentLoaderTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    ContentLoader loader;

    @Autowired
    ExamRepository exams;

    @Value("${certprep.content.dir}")
    String contentDir;

    private int count(String sql, Object... args) {
        return jdbc.queryForObject(sql, Integer.class, args);
    }

    @Test
    void loadsBothExamsInCatalogOrder() {
        assertThat(jdbc.queryForList("SELECT id FROM exams ORDER BY sort_order", String.class))
                .containsExactly("ccao-f", "clf-c02");
        assertThat(jdbc.queryForObject("SELECT version FROM exams WHERE id = 'ccao-f'", String.class)).isEqualTo("1.1");
    }

    @Test
    void loadsAll261QuestionsAsActive() {
        assertThat(count("SELECT COUNT(*) FROM questions WHERE active AND exam_id = 'ccao-f'")).isEqualTo(245);
        assertThat(count("SELECT COUNT(*) FROM questions WHERE active AND exam_id = 'clf-c02'")).isEqualTo(16);
    }

    @Test
    void labelsSourcedAndAiGeneratedQuestionsFromTheirReviewStatus() {
        assertThat(count("SELECT COUNT(*) FROM questions WHERE exam_id = 'ccao-f' AND label_id = 'sourced'")).isEqualTo(102);
        assertThat(count("SELECT COUNT(*) FROM questions WHERE exam_id = 'ccao-f' AND label_id = 'ai-generated'")).isEqualTo(143);
        assertThat(count("SELECT COUNT(*) FROM questions WHERE exam_id = 'clf-c02' AND label_id = 'sourced'")).isEqualTo(16);
        assertThat(jdbc.queryForList("SELECT evidence_heading FROM labels ORDER BY id", String.class))
                .containsExactly("Background", "Supported by");
    }

    @Test
    void everyQuestionHasItsRightAndWrongChoices() {
        assertThat(count("SELECT COUNT(*) FROM choices c JOIN questions q ON q.id = c.question_id "
                + "WHERE q.exam_id = 'ccao-f' AND c.is_correct")).isEqualTo(255);
        assertThat(count("SELECT COUNT(*) FROM questions q WHERE "
                + "(SELECT COUNT(*) FROM choices c WHERE c.question_id = q.id AND NOT c.is_correct) < 1")).isZero();
        assertThat(count("SELECT COUNT(*) FROM questions q WHERE NOT EXISTS "
                + "(SELECT 1 FROM question_sources s WHERE s.question_id = q.id AND s.role = 'source')")).isZero();
    }

    @Test
    void fullExamSetsResolveTo70QuestionsEach() {
        assertThat(exams.setQuestionIds("ccao-f", "full1")).hasSize(70).doesNotHaveDuplicates();
        assertThat(exams.setQuestionIds("ccao-f", "full2")).hasSize(70).doesNotHaveDuplicates();
    }

    @Test
    void fullExamOneNamesItsQuestionsAndSharesNoneWithFullExamTwo() {
        assertThat(count("SELECT COUNT(*) FROM question_set_questions WHERE exam_id = 'ccao-f' AND set_id = 'full1'"))
                .isEqualTo(70);
        assertThat(exams.setQuestionIds("ccao-f", "full1"))
                .doesNotContainAnyElementsOf(exams.setQuestionIds("ccao-f", "full2"));
    }

    @Test
    @Transactional
    void aSetThatNamesAnUnknownQuestionStopsTheLoad(@TempDir Path tmp) throws Exception {
        Path content = Path.of(contentDir).toAbsolutePath().normalize();
        copy(content, tmp);
        Path sets = tmp.resolve("sets.json");
        Files.writeString(sets, Files.readString(sets).replace("\"ccaof-medium-01\"", "\"no-such-question\""));
        ContentLoader broken = new ContentLoader(jdbc, tmp.toString());
        assertThatThrownBy(broken::load).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("no-such-question");
    }

    @Test
    @Transactional
    void aQuestionSourceThatIsNotHttpsStopsTheLoad(@TempDir Path tmp) throws Exception {
        assertLoadRefuses(tmp, "questions/clf-c02.json", "https://", "http://", "http://");
    }

    @Test
    @Transactional
    void anExamDaySourceThatIsNotHttpsStopsTheLoad(@TempDir Path tmp) throws Exception {
        assertLoadRefuses(tmp, "examday.json", "https://www.pearsonvue.com", "javascript:alert(1)//www.pearsonvue.com",
                "javascript:");
    }

    @Test
    @Transactional
    void anEligibilityLinkThatIsNotHttpsStopsTheLoad(@TempDir Path tmp) throws Exception {
        assertLoadRefuses(tmp, "catalog.json", "\"https://academy.claude.com/\"", "\"http://academy.claude.com/\"",
                "http://academy.claude.com/");
    }

    @Test
    @Transactional
    void aSetThatNamesAQuestionNotShownStopsTheLoad(@TempDir Path tmp) throws Exception {
        copy(Path.of(contentDir).toAbsolutePath().normalize(), tmp);
        Path file = tmp.resolve("questions/ccao-f.json");
        String text = Files.readString(file);
        int at = text.indexOf("\"id\": \"ccaof-medium-01\"");
        int status = text.indexOf("\"status\": \"checked\"", at);
        assertThat(at).isPositive();
        assertThat(status).isGreaterThan(at);
        Files.writeString(file, text.substring(0, status) + "\"status\": \"draft\""
                + text.substring(status + "\"status\": \"checked\"".length()));
        assertThatThrownBy(new ContentLoader(jdbc, tmp.toString())::load).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("ccaof-medium-01");
    }

    @Test
    @Transactional
    void anEligibilitySourceThatIsNotHttpsStopsTheLoad(@TempDir Path tmp) throws Exception {
        assertLoadRefuses(tmp, "catalog.json", "\"https://anthropic-partners.skilljar.com/page/certification-eligibility\"",
                "\"http://anthropic-partners.skilljar.com/page/certification-eligibility\"", "http://anthropic-partners");
    }

    private void assertLoadRefuses(Path tmp, String file, String from, String to, String expectedInMessage)
            throws Exception {
        copy(Path.of(contentDir).toAbsolutePath().normalize(), tmp);
        Path f = tmp.resolve(file);
        String text = Files.readString(f);
        assertThat(text).contains(from);
        Files.writeString(f, text.replaceFirst(java.util.regex.Pattern.quote(from),
                java.util.regex.Matcher.quoteReplacement(to)));
        assertThatThrownBy(new ContentLoader(jdbc, tmp.toString())::load).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining(expectedInMessage).hasMessageContaining("https");
    }

    private static void copy(Path from, Path to) throws Exception {
        try (var files = Files.walk(from)) {
            for (Path f : files.toList()) {
                Path target = to.resolve(from.relativize(f).toString());
                if (Files.isDirectory(f)) {
                    Files.createDirectories(target);
                } else {
                    Files.copy(f, target);
                }
            }
        }
    }

    @Test
    void claudeExamKeepsTheEligibilityBannerAndNoQuestionCountClaim() {
        var row = jdbc.queryForMap("SELECT * FROM exams WHERE id = 'ccao-f'");
        assertThat(row.get("question_count")).isNull();
        assertThat((String) row.get("question_count_note")).startsWith("Not stated");
        assertThat((String) row.get("eligibility")).contains("Claude Partner Network");
        assertThat(row.get("not_eligible_url")).isEqualTo("https://academy.claude.com/");
    }

    @Test
    void examDayItemsKeepTheirVendorSourceAndCheckedDate() {
        assertThat(count("SELECT COUNT(*) FROM exam_day_items")).isEqualTo(22);
        assertThat(count("SELECT COUNT(*) FROM exam_day_items i WHERE i.checked_on IS NULL OR NOT EXISTS "
                + "(SELECT 1 FROM exam_day_item_sources s WHERE s.item_id = i.id)")).isZero();
    }

    @Test
    void examsAndSetsTakenOutOfTheContentAreNoLongerListed() {
        jdbc.update("INSERT INTO exams (id, vendor, name, short_name, code, version, minutes, sort_order) "
                + "VALUES ('old-exam', 'X', 'Old exam', 'Old', 'OLD', '1', 60, 9)");
        jdbc.update("INSERT INTO question_sets (exam_id, id, kind, name, minutes, sort_order) "
                + "VALUES ('ccao-f', 'old-set', 'mock', 'Old set', 10, 99)");
        try {
            loader.load();
            assertThat(exams.findAll()).extracting(ExamView::id).containsExactly("ccao-f", "clf-c02");
            assertThat(exams.sets("ccao-f")).extracting(SetView::id).doesNotContain("old-set").contains("full1", "t1");
            assertThat(exams.set("ccao-f", "old-set")).isEmpty();
        } finally {
            jdbc.update("DELETE FROM question_sets WHERE id = 'old-set'");
            jdbc.update("DELETE FROM exams WHERE id = 'old-exam'");
        }
    }

    @Test
    void loadingAgainChangesNothing() {
        List<String> choiceIdsBefore = jdbc.queryForList("SELECT id FROM choices ORDER BY id", String.class);
        int sourcesBefore = count("SELECT COUNT(*) FROM sources");

        loader.load();

        assertThat(jdbc.queryForList("SELECT id FROM choices ORDER BY id", String.class)).isEqualTo(choiceIdsBefore);
        assertThat(count("SELECT COUNT(*) FROM sources")).isEqualTo(sourcesBefore);
        assertThat(count("SELECT COUNT(*) FROM questions WHERE active")).isEqualTo(261);
    }
}
