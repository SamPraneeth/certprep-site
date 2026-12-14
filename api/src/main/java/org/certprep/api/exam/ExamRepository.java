package org.certprep.api.exam;

import java.sql.Date;
import java.sql.ResultSet;
import java.sql.SQLException;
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

    public Optional<ExamView> findDetail(String id) {
        return find(id).map(e -> e.withDetail(domains(id), sets(id), sources(id)));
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
                       (SELECT COUNT(*) FROM questions q JOIN question_set_pools p
                          ON p.exam_id = q.exam_id AND p.pool = q.pool
                        WHERE p.exam_id = s.exam_id AND p.set_id = s.id AND q.active) AS question_count
                FROM question_sets s WHERE s.exam_id = ? AND s.active ORDER BY s.sort_order
                """, (rs, n) -> set(rs), examId);
    }

    public Optional<SetView> set(String examId, String setId) {
        return sets(examId).stream().filter(s -> s.id().equals(setId)).findFirst();
    }

    public List<String> setPools(String examId, String setId) {
        return jdbc.queryForList("SELECT pool FROM question_set_pools WHERE exam_id = ? AND set_id = ? ORDER BY sort_order",
                String.class, examId, setId);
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
                rs.getString("description"), rs.getInt("question_count"));
    }

    private static ExamView exam(ResultSet rs) throws SQLException {
        EligibilityView eligibility = rs.getString("eligibility") == null ? null : new EligibilityView(
                rs.getString("eligibility"), rs.getString("eligibility_url"), date(rs, "eligibility_checked_on"),
                rs.getString("not_eligible_text"), rs.getString("not_eligible_label"), rs.getString("not_eligible_url"));
        return new ExamView(rs.getString("id"), rs.getString("vendor"), rs.getString("name"),
                rs.getString("short_name"), rs.getString("code"), rs.getString("version"), date(rs, "effective_on"),
                date(rs, "retires_on"), rs.getString("retires_note"), rs.getString("level_name"), rs.getInt("minutes"),
                (Integer) rs.getObject("question_count"), (Integer) rs.getObject("scored_count"),
                rs.getString("question_count_note"), rs.getString("passing"), rs.getString("price"),
                rs.getString("delivery"), rs.getString("question_types"), date(rs, "facts_checked_on"), eligibility,
                null, null, null);
    }

    static String date(ResultSet rs, String column) throws SQLException {
        Date d = rs.getDate(column);
        return d == null ? null : d.toLocalDate().toString();
    }
}
