package org.certprep.api.content;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.certprep.api.content.ContentFiles.Catalog;
import org.certprep.api.content.ContentFiles.ExamDayFile;
import org.certprep.api.content.ContentFiles.Question;
import org.certprep.api.content.ContentFiles.QuestionFile;
import org.certprep.api.content.ContentFiles.SetsFile;
import org.certprep.api.content.ContentFiles.Source;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/**
 * Copies the JSON content (catalog, sets, questions, exam-day items) into the database.
 * Safe to run on every start: rows are updated in place, and questions or choices that are
 * no longer in the files are marked inactive instead of deleted, so saved attempts keep working.
 */
@Service
public class ContentLoader {

    /** Only questions with these statuses are shown. Anything else (drafts, placeholders) stays out. */
    static final Map<String, String> LABEL_FOR_STATUS = Map.of("checked", "sourced", "reviewed", "ai-generated");

    private static final Logger log = LoggerFactory.getLogger(ContentLoader.class);

    private final JdbcTemplate jdbc;
    private final Path dir;
    private final JsonMapper json = JsonMapper.builder().build();
    private Map<String, Long> sourceIds;

    public ContentLoader(JdbcTemplate jdbc, @Value("${certprep.content.dir}") String dir) {
        this.jdbc = jdbc;
        this.dir = Path.of(dir).toAbsolutePath().normalize();
    }

    public record Summary(int exams, int questions, int examDayItems) {
    }

    @Transactional
    public Summary load() {
        if (!Files.isDirectory(dir)) {
            throw new IllegalStateException("Content folder not found: " + dir
                    + ". Run the API from the api folder, or set certprep.content.dir.");
        }
        sourceIds = new HashMap<>();
        jdbc.query("SELECT id, label, url, site FROM sources",
                rs -> {
                    sourceIds.put(sourceKey(rs.getString("label"), rs.getString("url"), rs.getString("site")),
                            rs.getLong("id"));
                });

        loadLabels();
        Catalog catalog = read("catalog.json", Catalog.class);
        loadExams(catalog);
        int questions = 0;
        for (ContentFiles.Exam exam : catalog.exams()) {
            Path file = dir.resolve("questions").resolve(exam.id() + ".json");
            if (Files.exists(file)) {
                questions += loadQuestions(exam.id(), json.readValue(file.toFile(), QuestionFile.class));
            }
        }
        // After the questions, so a set or an owner check that names a question can be checked against them.
        loadSets(read("sets.json", SetsFile.class));
        loadOwnerChecks();
        loadStudyGuide();
        int dayItems = loadExamDay(read("examday.json", ExamDayFile.class));
        Summary summary = new Summary(catalog.exams().size(), questions, dayItems);
        log.info("Content loaded from {}: {} exams, {} questions, {} exam-day items",
                dir, summary.exams(), summary.questions(), summary.examDayItems());
        return summary;
    }

    private <T> T read(String name, Class<T> type) {
        return json.readValue(dir.resolve(name).toFile(), type);
    }

    private void loadLabels() {
        upsert("labels", Map.of("id", "sourced"), cols(
                "title", "AI-generated · answer backed by the linked official page",
                "description", "Written with AI. The answer is backed by the official page linked with it.",
                "evidence_heading", "Supported by"));
        upsert("labels", Map.of("id", "ai-generated"), cols(
                "title", "AI-generated to follow the official exam guide · not yet backed by an official source",
                "description", "Written with AI to follow the official exam guide. "
                        + "The answer was reviewed, but no official page backs it yet.",
                "evidence_heading", "Background"));
    }

    private void loadExams(Catalog catalog) {
        // Exams taken out of the catalog stay in the table (old results point at them) but are no longer listed.
        jdbc.update("UPDATE exams SET active = FALSE");
        int order = 0;
        for (ContentFiles.Exam e : catalog.exams()) {
            var notEligible = e.notEligible();
            upsert("exams", Map.of("id", e.id()), cols(
                    "vendor", e.vendor(), "name", e.name(), "short_name", e.shortName(), "code", e.code(),
                    "version", e.version(), "effective_on", date(e.effective()), "retires_on", date(e.retires()),
                    "retires_note", e.retiresNote(), "level_name", e.level(), "minutes", e.minutes(),
                    "question_count", e.questions(), "scored_count", e.scored(),
                    "question_count_note", e.questionsNote(), "passing", e.passing(), "price", e.price(),
                    "delivery", e.delivery(), "question_types", e.questionTypes(),
                    "eligibility", e.eligibility(), "eligibility_url", https(e.eligibilitySource(), e.id() + " eligibility"),
                    "eligibility_checked_on", date(e.eligibilityCheckedOn()),
                    "not_eligible_text", notEligible == null ? null : notEligible.text(),
                    "not_eligible_label", notEligible == null ? null : notEligible.label(),
                    "not_eligible_url", notEligible == null ? null : https(notEligible.url(), e.id() + " notEligible"),
                    "facts_checked_on", date(catalog.checkedOn()), "sort_order", order++, "active", true));

            jdbc.update("DELETE FROM exam_sources WHERE exam_id = ?", e.id());
            int i = 0;
            for (Source s : nonNull(e.sources())) {
                insertExamSource(e.id(), "reference", i++, s, null);
            }
            if (e.eligibilitySource() != null) {
                insertExamSource(e.id(), "eligibility", 0,
                        new Source("Who can take this exam", e.eligibilitySource(), null), e.eligibilityCheckedOn());
            }
            if (notEligible != null && notEligible.source() != null) {
                insertExamSource(e.id(), "not-eligible", 0,
                        new Source("Claude Academy FAQ", notEligible.source(), null), e.eligibilityCheckedOn());
            }
            if (e.questionsSource() != null) {
                var fs = e.questionsSource();
                insertExamSource(e.id(), "question-count", 0, new Source(fs.label(), fs.url(), null), fs.checkedOn());
            }
            if (e.minutesSource() != null) {
                var fs = e.minutesSource();
                insertExamSource(e.id(), "minutes", 0, new Source(fs.label(), fs.url(), null), fs.checkedOn());
            }

            int d = 0;
            for (ContentFiles.Domain domain : e.domains()) {
                upsert("exam_domains", Map.of("exam_id", e.id(), "id", domain.id()),
                        cols("name", domain.name(), "weight", domain.weight(), "sort_order", d++));
                int t = 0;
                for (ContentFiles.Task task : nonNull(domain.tasks())) {
                    upsert("exam_tasks", Map.of("exam_id", e.id(), "id", task.id()),
                            cols("domain_id", domain.id(), "name", task.name(), "sort_order", t++));
                }
            }
        }
    }

    private void insertExamSource(String examId, String role, int order, Source s, String checkedOn) {
        jdbc.update("INSERT INTO exam_sources (exam_id, role, sort_order, source_id, checked_on) VALUES (?, ?, ?, ?, ?)",
                examId, role, order, sourceId(s), date(checkedOn));
    }

    private void loadSets(SetsFile sets) {
        jdbc.update("UPDATE question_sets SET active = FALSE");
        int order = 0;
        for (ContentFiles.QuestionSet s : sets.sets()) {
            upsert("question_sets", Map.of("exam_id", s.exam(), "id", s.id()), cols(
                    "kind", s.kind(), "name", s.name(), "minutes", s.minutes(), "description", s.desc(),
                    "sort_order", order++, "active", true));
            jdbc.update("DELETE FROM question_set_pools WHERE exam_id = ? AND set_id = ?", s.exam(), s.id());
            int p = 0;
            for (String pool : nonNull(s.from())) {
                jdbc.update("INSERT INTO question_set_pools (exam_id, set_id, sort_order, pool) VALUES (?, ?, ?, ?)",
                        s.exam(), s.id(), p++, pool);
            }
            jdbc.update("DELETE FROM question_set_questions WHERE exam_id = ? AND set_id = ?", s.exam(), s.id());
            int n = 0;
            Set<String> listed = new HashSet<>();
            for (String questionId : nonNull(s.questions())) {
                if (!listed.add(questionId)) {
                    throw new IllegalStateException("Set " + s.id() + " lists question " + questionId + " twice");
                }
                Integer found = jdbc.queryForObject(
                        "SELECT COUNT(*) FROM questions WHERE id = ? AND exam_id = ? AND active", Integer.class,
                        questionId, s.exam());
                if (found == null || found == 0) {
                    throw new IllegalStateException("Set " + s.id() + " lists question " + questionId
                            + ", which is not a shown " + s.exam() + " question");
                }
                jdbc.update("INSERT INTO question_set_questions (exam_id, set_id, sort_order, question_id) "
                        + "VALUES (?, ?, ?, ?)", s.exam(), s.id(), n++, questionId);
            }
        }
    }

    /**
     * The site owner's spot checks, from owner-checks.json. A question not listed is "not owner-checked".
     * Without the file, nothing is checked.
     */
    private void loadOwnerChecks() {
        jdbc.update("UPDATE questions SET owner_checked = FALSE, owner_checked_on = NULL");
        if (!Files.exists(dir.resolve("owner-checks.json"))) {
            return;
        }
        Set<String> seen = new HashSet<>();
        for (ContentFiles.OwnerCheck c : nonNull(read("owner-checks.json", ContentFiles.OwnerChecksFile.class).checked())) {
            if (c.id() == null || !seen.add(c.id())) {
                throw new IllegalStateException("owner-checks.json lists question " + c.id() + " twice or without an id");
            }
            int updated = jdbc.update("UPDATE questions SET owner_checked = TRUE, owner_checked_on = ? WHERE id = ? AND active",
                    date(c.on()), c.id());
            if (updated == 0) {
                throw new IllegalStateException("owner-checks.json lists question " + c.id()
                        + ", which is not a shown question");
            }
        }
    }

    /** Knowledge base articles and worked examples. Either file may be missing: then that part is empty. */
    private void loadStudyGuide() {
        jdbc.update("UPDATE articles SET active = FALSE");
        jdbc.update("UPDATE worked_examples SET active = FALSE");
        if (Files.exists(dir.resolve("articles.json"))) {
            int order = 0;
            for (ContentFiles.Article a : nonNull(read("articles.json", ContentFiles.ArticlesFile.class).articles())) {
                upsert("articles", Map.of("id", a.id()), cols(
                        "exam_id", a.exam(), "domain_id", a.domain(), "title", a.title(), "minutes", a.minutes(),
                        "status", a.status(), "reviewed_on", date(a.reviewed()), "summary", a.summary(),
                        "sort_order", order++, "active", true));
                jdbc.update("DELETE FROM article_tasks WHERE article_id = ?", a.id());
                jdbc.update("DELETE FROM article_section_items WHERE article_id = ?", a.id());
                jdbc.update("DELETE FROM article_sections WHERE article_id = ?", a.id());
                jdbc.update("DELETE FROM article_sources WHERE article_id = ?", a.id());
                int t = 0;
                for (String task : nonNull(a.tasks())) {
                    requireTask(a.exam(), task, "Article " + a.id());
                    jdbc.update("INSERT INTO article_tasks (article_id, sort_order, exam_id, task_id) VALUES (?, ?, ?, ?)",
                            a.id(), t++, a.exam(), task);
                }
                int sec = 0;
                for (ContentFiles.Section section : nonNull(a.sections())) {
                    jdbc.update("INSERT INTO article_sections (article_id, sort_order, heading) VALUES (?, ?, ?)",
                            a.id(), sec, section.h());
                    int i = 0;
                    for (String p : nonNull(section.p())) {
                        insertArticleItem(a.id(), sec, i++, "paragraph", p);
                    }
                    for (String b : nonNull(section.list())) {
                        insertArticleItem(a.id(), sec, i++, "bullet", b);
                    }
                    sec++;
                }
                int src = 0;
                for (Source s : nonNull(a.sources())) {
                    jdbc.update("INSERT INTO article_sources (article_id, sort_order, source_id) VALUES (?, ?, ?)",
                            a.id(), src++, sourceId(s));
                }
            }
        }
        if (Files.exists(dir.resolve("examples.json"))) {
            int order = 0;
            for (ContentFiles.Example x : nonNull(read("examples.json", ContentFiles.ExamplesFile.class).examples())) {
                if (x.task() != null) {
                    requireTask(x.exam(), x.task(), "Worked example " + x.id());
                }
                upsert("worked_examples", Map.of("id", x.id()), cols(
                        "exam_id", x.exam(), "domain_id", x.domain(), "task_id", x.task(), "title", x.title(),
                        "status", x.status(), "situation", x.situation(), "weak_text", x.before(),
                        "better_text", x.after(), "why", x.why(), "sort_order", order++, "active", true));
            }
        }
    }

    private void requireTask(String examId, String taskId, String what) {
        Integer found = jdbc.queryForObject("SELECT COUNT(*) FROM exam_tasks WHERE exam_id = ? AND id = ?",
                Integer.class, examId, taskId);
        if (found == null || found == 0) {
            throw new IllegalStateException(what + " names task " + taskId + ", which is not in exam " + examId);
        }
    }

    private void insertArticleItem(String articleId, int section, int order, String kind, String body) {
        jdbc.update("INSERT INTO article_section_items (article_id, section_order, sort_order, kind, body) "
                + "VALUES (?, ?, ?, ?, ?)", articleId, section, order, kind, body);
    }

    private int loadQuestions(String examId, QuestionFile file) {
        jdbc.update("UPDATE questions SET active = FALSE WHERE exam_id = ?", examId);
        jdbc.update("UPDATE choices SET active = FALSE WHERE question_id IN "
                + "(SELECT id FROM questions WHERE exam_id = ?)", examId);
        int order = 0;
        int loaded = 0;
        for (Question q : file.questions()) {
            String label = LABEL_FOR_STATUS.get(q.status());
            if (label == null) {
                log.info("Skipping question {} with status '{}' (not checked or reviewed)", q.id(), q.status());
                continue;
            }
            if (!examId.equals(q.exam())) {
                throw new IllegalStateException("Question " + q.id() + " belongs to " + q.exam() + ", not " + examId);
            }
            var review = q.review();
            upsert("questions", Map.of("id", q.id()), cols(
                    "exam_id", examId, "exam_version", q.examVersion(), "pool", q.set(),
                    "domain_id", q.domain(), "task_id", q.task(), "stem", q.stem(),
                    "role_title", q.role() == null ? null : q.role().title(),
                    "role_text", q.role() == null ? null : q.role().text(),
                    "explanation", q.why(), "label_id", label, "origin", q.origin(),
                    "checked_by", q.checkedBy(), "checked_on", date(q.checkedOn()),
                    "review_result", review == null ? null : review.result(),
                    "review_note", review == null ? null : review.note(),
                    "sort_order", order++, "active", true));

            Set<String> seen = new HashSet<>();
            int c = 0;
            List<Map.Entry<String, Boolean>> all = new ArrayList<>();
            q.correct().forEach(text -> all.add(Map.entry(text, true)));
            q.wrong().forEach(text -> all.add(Map.entry(text, false)));
            for (var choice : all) {
                String id = choiceId(q.id(), choice.getKey());
                if (!seen.add(id)) {
                    throw new IllegalStateException("Question " + q.id() + " has the same choice twice: " + choice.getKey());
                }
                upsert("choices", Map.of("id", id), cols("question_id", q.id(), "body", choice.getKey(),
                        "is_correct", choice.getValue(), "sort_order", c++, "active", true));
            }

            jdbc.update("DELETE FROM question_sources WHERE question_id = ?", q.id());
            if (q.source() != null) {
                insertQuestionSource(q.id(), "source", 0, q.source());
            }
            int e = 0;
            for (Source s : nonNull(q.evidence())) {
                insertQuestionSource(q.id(), "evidence", e++, s);
            }
            loaded++;
        }
        return loaded;
    }

    private void insertQuestionSource(String questionId, String role, int order, Source s) {
        jdbc.update("INSERT INTO question_sources (question_id, role, sort_order, source_id) VALUES (?, ?, ?, ?)",
                questionId, role, order, sourceId(s));
    }

    private int loadExamDay(ExamDayFile file) {
        jdbc.update("DELETE FROM exam_day_item_sources");
        jdbc.update("DELETE FROM exam_day_item_exams");
        jdbc.update("DELETE FROM exam_day_items");
        int id = 0;
        for (var group : nonNull(file.checklist())) {
            for (var item : group.items()) {
                insertDayItem(++id, "checklist", group.when(), null, item.text(), item.checkedOn(), item.exams(),
                        List.of(item.source()));
            }
        }
        for (var rule : nonNull(file.endRules())) {
            insertDayItem(++id, "end-rule", null, rule.rule(), rule.detail(), rule.checkedOn(), rule.exams(),
                    rule.sources());
        }
        for (var item : nonNull(file.ifItHappens())) {
            insertDayItem(++id, "if-it-happens", null, null, item.text(), item.checkedOn(), item.exams(),
                    List.of(item.source()));
        }
        return id;
    }

    private void insertDayItem(int id, String kind, String section, String title, String body, String checkedOn,
            List<String> exams, List<Source> sources) {
        jdbc.update("INSERT INTO exam_day_items (id, kind, section_name, title, body, checked_on, sort_order) "
                + "VALUES (?, ?, ?, ?, ?, ?, ?)", id, kind, section, title, body, date(checkedOn), id);
        for (String exam : nonNull(exams)) {
            jdbc.update("INSERT INTO exam_day_item_exams (item_id, exam_id) VALUES (?, ?)", id, exam);
        }
        int i = 0;
        for (Source s : nonNull(sources)) {
            jdbc.update("INSERT INTO exam_day_item_sources (item_id, sort_order, source_id) VALUES (?, ?, ?)",
                    id, i++, sourceId(s));
        }
    }

    private long sourceId(Source s) {
        https(s.url(), "source \"" + s.label() + "\"");
        String key = sourceKey(s.label(), s.url(), s.site());
        Long existing = sourceIds.get(key);
        if (existing != null) {
            return existing;
        }
        var keys = new GeneratedKeyHolder();
        jdbc.update(con -> {
            var ps = con.prepareStatement("INSERT INTO sources (label, url, site) VALUES (?, ?, ?)",
                    new String[] {"id"});
            ps.setString(1, s.label());
            ps.setString(2, s.url());
            ps.setString(3, s.site());
            return ps;
        }, keys);
        long id = keys.getKey().longValue();
        sourceIds.put(key, id);
        return id;
    }

    /** Every link the site shows must be https. A missing link (null) is fine: the source is named without one. */
    static String https(String url, String where) {
        if (url == null) {
            return null;
        }
        java.net.URI uri;
        try {
            uri = new java.net.URI(url);
        } catch (java.net.URISyntaxException e) {
            uri = null;
        }
        if (uri == null || !"https".equals(uri.getScheme()) || uri.getHost() == null) {
            throw new IllegalStateException("Link for " + where + " must be an https:// address: " + url);
        }
        return url;
    }

    private static String sourceKey(String label, String url, String site) {
        return label + "\u0000" + url + "\u0000" + site;
    }

    /** Stable, opaque id: the same question and text always give the same id. */
    static String choiceId(String questionId, String text) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256")
                    .digest((questionId + "\n" + text).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash).substring(0, 16);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    /** Updates the row with these keys, or inserts it when there is none. Works on MySQL and H2. */
    private void upsert(String table, Map<String, Object> key, Map<String, Object> values) {
        List<Object> args = new ArrayList<>(values.values());
        args.addAll(key.values());
        String set = String.join(", ", values.keySet().stream().map(c -> c + " = ?").toList());
        String where = String.join(" AND ", key.keySet().stream().map(c -> c + " = ?").toList());
        int updated = jdbc.update("UPDATE " + table + " SET " + set + " WHERE " + where, args.toArray());
        if (updated == 0) {
            Map<String, Object> all = new LinkedHashMap<>(key);
            all.putAll(values);
            String columns = String.join(", ", all.keySet());
            String marks = String.join(", ", all.keySet().stream().map(c -> "?").toList());
            jdbc.update("INSERT INTO " + table + " (" + columns + ") VALUES (" + marks + ")", all.values().toArray());
        }
    }

    private static Map<String, Object> cols(Object... pairs) {
        Map<String, Object> map = new LinkedHashMap<>();
        for (int i = 0; i < pairs.length; i += 2) {
            map.put((String) pairs[i], pairs[i + 1]);
        }
        return map;
    }

    private static LocalDate date(String value) {
        return value == null || value.isBlank() ? null : LocalDate.parse(value);
    }

    private static <T> List<T> nonNull(List<T> list) {
        return list == null ? List.of() : list;
    }
}
