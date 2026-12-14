package org.certprep.api.content;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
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
        String sql = "SELECT COUNT(*) FROM questions q JOIN question_set_pools p "
                + "ON p.exam_id = q.exam_id AND p.pool = q.pool WHERE p.exam_id = 'ccao-f' AND p.set_id = ? AND q.active";
        assertThat(count(sql, "full1")).isEqualTo(70);
        assertThat(count(sql, "full2")).isEqualTo(70);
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
