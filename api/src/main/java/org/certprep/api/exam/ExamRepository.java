package org.certprep.api.exam;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.certprep.api.web.Views.DomainView;
import org.certprep.api.web.Views.EligibilityView;
import org.certprep.api.web.Views.ExamView;
import org.certprep.api.web.Views.SetView;
import org.certprep.api.web.Views.SourceView;
import org.certprep.api.web.Views.TaskView;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

@Repository
public class ExamRepository {

    private final JdbcTemplate jdbc;

    public ExamRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<ExamView> findAll() {
        return jdbc.query("SELECT * FROM exams WHERE active ORDER BY sort_order", (rs, n) -> exam(rs));
    }

    public Optional<ExamView> find(String id) {
        return jdbc.query("SELECT * FROM exams WHERE id = ?", (rs, n) -> exam(rs), id).stream().findFirst();
    }

    /** Only exams still in the catalog have a page; results of removed exams stay readable by attempt. */
    public Optional<ExamView> findDetail(String id) {
        return find(id).filter(ExamView::active).map(e -> e.withDetail(domains(id), sets(id), sources(id)));
    }

    public List<DomainView> domains(String examId) {
        Map<String, List<TaskView>> tasks = new LinkedHashMap<>();
        jdbc.query("SELECT domain_id, id, name FROM exam_tasks WHERE exam_id = ? ORDER BY domain_id, sort_order",
                rs -> {
                    tasks.computeIfAbsent(rs.getString("domain_id"), k -> new ArrayList<>())
                            .add(new TaskView(rs.getString("id"), rs.getString("name")));
                }, examId);
        return jdbc.query("SELECT id, name, weight FROM exam_domains WHERE exam_id = ? ORDER BY sort_order",
                (rs, n) -> new DomainView(rs.getString("id"), rs.getString("name"), (Integer) rs.getObject("weight"),
                        tasks.getOrDefault(rs.getString("id"), List.of())),
                examId);
    }

    public Optional<DomainView> domain(String examId, String domainId) {
        return domains(examId).stream().filter(d -> d.id().equals(domainId)).findFirst();
    }

    public List<SetView> sets(String examId) {
        return jdbc.query("""
                SELECT s.id, s.kind, s.name, s.minutes, s.description,
                       (SELECT COUNT(*) FROM questions q
                        WHERE q.exam_id = s.exam_id AND q.active AND (
                          q.pool IN (SELECT p.pool FROM question_set_pools p
                                     WHERE p.exam_id = s.exam_id AND p.set_id = s.id)
                          OR q.id IN (SELECT sq.question_id FROM question_set_questions sq
                                      WHERE sq.exam_id = s.exam_id AND sq.set_id = s.id))) AS question_count,
                       (SELECT COUNT(*) FROM questions q
                        WHERE q.exam_id = s.exam_id AND q.active AND q.owner_checked AND (
                          q.pool IN (SELECT p.pool FROM question_set_pools p
                                     WHERE p.exam_id = s.exam_id AND p.set_id = s.id)
                          OR q.id IN (SELECT sq.question_id FROM question_set_questions sq
                                      WHERE sq.exam_id = s.exam_id AND sq.set_id = s.id))) AS owner_checked_count
                FROM question_sets s WHERE s.exam_id = ? AND s.active ORDER BY s.sort_order
                """, (rs, n) -> set(rs), examId);
    }

    public Optional<SetView> set(String examId, String setId) {
        return sets(examId).stream().filter(s -> s.id().equals(setId)).findFirst();
    }

    /** The shown questions in a set: everything in its pools, plus the questions it names one by one. */
    public List<String> setQuestionIds(String examId, String setId) {
        return jdbc.queryForList("""
                SELECT q.id FROM questions q
                WHERE q.exam_id = ? AND q.active AND (
                  q.pool IN (SELECT p.pool FROM question_set_pools p WHERE p.exam_id = ? AND p.set_id = ?)
                  OR q.id IN (SELECT sq.question_id FROM question_set_questions sq
                              WHERE sq.exam_id = ? AND sq.set_id = ?))
                ORDER BY q.sort_order
                """, String.class, examId, examId, setId, examId, setId);
    }

    private List<SourceView> sources(String examId) {
        return jdbc.query("""
                SELECT s.label, s.url, s.site, es.role, es.checked_on
                FROM exam_sources es JOIN sources s ON s.id = es.source_id
                WHERE es.exam_id = ? ORDER BY es.role = 'reference' DESC, es.role, es.sort_order
                """, (rs, n) -> new SourceView(rs.getString("label"), rs.getString("url"), rs.getString("site"),
                rs.getString("role"), date(rs, "checked_on")), examId);
    }

    private static SetView set(ResultSet rs) throws SQLException {
        return new SetView(rs.getString("id"), rs.getString("kind"), rs.getString("name"), rs.getInt("minutes"),
                rs.getString("description"), rs.getInt("question_count"), rs.getInt("owner_checked_count"));
    }

    private static ExamView exam(ResultSet rs) throws SQLException {
        EligibilityView eligibility = rs.getString("eligibility") == null ? null : new EligibilityView(
                rs.getString("eligibility"), rs.getString("eligibility_url"), date(rs, "eligibility_checked_on"),
                rs.getString("not_eligible_text"), rs.getString("not_eligible_label"), rs.getString("not_eligible_url"));
        return new ExamView(rs.getString("id"), rs.getString("vendor"), rs.getString("name"),
                rs.getString("short_name"), rs.getString("code"), rs.getString("version"), date(rs, "effective_on"),
                date(rs, "retires_on"), rs.getString("retires_note"), retired(rs.getDate("retires_on")),
                rs.getBoolean("active"),
                rs.getString("level_name"), rs.getInt("minutes"),
                (Integer) rs.getObject("question_count"), (Integer) rs.getObject("scored_count"),
                rs.getString("question_count_note"), rs.getString("passing"), rs.getString("price"),
                rs.getString("delivery"), rs.getString("question_types"), date(rs, "facts_checked_on"), eligibility,
                null, null, null);
    }

    /**
     * An exam retires at the start of its retirement day, counted in UTC so the answer doesn't depend on where
     * the server runs.
     */
    static boolean retired(Date retiresOn) {
        return retiresOn != null && !retiresOn.toLocalDate().isAfter(LocalDate.now(ZoneOffset.UTC));
    }

    static String date(ResultSet rs, String column) throws SQLException {
        Date d = rs.getDate(column);
        return d == null ? null : d.toLocalDate().toString();
    }
}
