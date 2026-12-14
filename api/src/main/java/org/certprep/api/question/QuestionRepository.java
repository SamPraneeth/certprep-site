package org.certprep.api.question;

import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.stream.Collectors;
import org.certprep.api.web.Views.ChoiceView;
import org.certprep.api.web.Views.LabelView;
import org.certprep.api.web.Views.RoleView;
import org.certprep.api.web.Views.SourceView;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads questions with their choices, label and sources. */
@Repository
public class QuestionRepository {

    /** One question as stored, including the answer key. Never sent to the browser as is. */
    public record Question(String id, String examId, String examVersion, String pool, String domainId,
            String domainName, String taskId, String taskName, String stem, RoleView role, String explanation,
            LabelView label, String evidenceHeading, boolean active, List<Choice> choices, SourceView source,
            List<SourceView> evidence, boolean ownerChecked) {

        public List<String> correctChoiceIds() {
            return choices.stream().filter(Choice::correct).map(Choice::id).toList();
        }

        public List<ChoiceView> choiceViews() {
            return choices.stream().map(c -> new ChoiceView(c.id(), c.text())).toList();
        }
    }

    public record Choice(String id, String text, boolean correct, boolean active) {
    }

    /** Optional filters. Null means "any". */
    public record Filter(String examId, String domainId, String taskId, List<String> pools, Collection<String> ids,
            boolean activeOnly) {
    }

    private static final String SELECT = """
            SELECT q.id, q.exam_id, q.exam_version, q.pool, q.domain_id, d.name AS domain_name, q.task_id,
                   t.name AS task_name, q.stem, q.role_title, q.role_text, q.explanation, q.active, q.owner_checked,
                   l.id AS label_id, l.title AS label_title, l.description AS label_description, l.evidence_heading
            FROM questions q
            JOIN labels l ON l.id = q.label_id
            JOIN exam_domains d ON d.exam_id = q.exam_id AND d.id = q.domain_id
            LEFT JOIN exam_tasks t ON t.exam_id = q.exam_id AND t.id = q.task_id
            WHERE 1 = 1
            """;

    private final NamedParameterJdbcTemplate named;

    public QuestionRepository(JdbcTemplate jdbc) {
        this.named = new NamedParameterJdbcTemplate(jdbc);
    }

    public Optional<Question> find(String id) {
        return find(new Filter(null, null, null, null, List.of(id), false)).stream().findFirst();
    }

    public List<Question> find(Filter f) {
        StringBuilder sql = new StringBuilder(SELECT);
        var p = new MapSqlParameterSource();
        if (f.examId() != null) {
            sql.append(" AND q.exam_id = :exam");
            p.addValue("exam", f.examId());
        }
        if (f.domainId() != null) {
            sql.append(" AND q.domain_id = :domain");
            p.addValue("domain", f.domainId());
        }
        if (f.taskId() != null) {
            sql.append(" AND q.task_id = :task");
            p.addValue("task", f.taskId());
        }
        if (f.pools() != null) {
            if (f.pools().isEmpty()) {
                return List.of();
            }
            sql.append(" AND q.pool IN (:pools)");
            p.addValue("pools", f.pools());
        }
        if (f.ids() != null) {
            if (f.ids().isEmpty()) {
                return List.of();
            }
            sql.append(" AND q.id IN (:ids)");
            p.addValue("ids", f.ids());
        }
        if (f.activeOnly()) {
            sql.append(" AND q.active");
        }
        sql.append(" ORDER BY q.exam_id, q.sort_order");

        List<Row> rows = named.query(sql.toString(), p, (rs, n) -> new Row(
                rs.getString("id"), rs.getString("exam_id"), rs.getString("exam_version"), rs.getString("pool"),
                rs.getString("domain_id"), rs.getString("domain_name"), rs.getString("task_id"),
                rs.getString("task_name"), rs.getString("stem"),
                rs.getString("role_title") == null ? null : new RoleView(rs.getString("role_title"), rs.getString("role_text")),
                rs.getString("explanation"),
                new LabelView(rs.getString("label_id"), rs.getString("label_title"), rs.getString("label_description")),
                rs.getString("evidence_heading"), rs.getBoolean("active"), rs.getBoolean("owner_checked")));
        if (rows.isEmpty()) {
            return List.of();
        }
        List<String> ids = rows.stream().map(Row::id).toList();
        Map<String, List<Choice>> choices = choices(ids, f.activeOnly());
        Map<String, Map<String, List<SourceView>>> sources = sources(ids);
        List<Question> out = new ArrayList<>();
        for (Row r : rows) {
            var s = sources.getOrDefault(r.id(), Map.of());
            List<SourceView> src = s.getOrDefault("source", List.of());
            out.add(new Question(r.id(), r.examId(), r.examVersion(), r.pool(), r.domainId(), r.domainName(),
                    r.taskId(), r.taskName(), r.stem(), r.role(), r.explanation(), r.label(), r.evidenceHeading(),
                    r.active(), choices.getOrDefault(r.id(), List.of()), src.isEmpty() ? null : src.get(0),
                    s.getOrDefault("evidence", List.of()), r.ownerChecked()));
        }
        return out;
    }

    private record Row(String id, String examId, String examVersion, String pool, String domainId, String domainName,
            String taskId, String taskName, String stem, RoleView role, String explanation, LabelView label,
            String evidenceHeading, boolean active, boolean ownerChecked) {
    }

    private Map<String, List<Choice>> choices(List<String> ids, boolean activeOnly) {
        Map<String, List<Choice>> out = new HashMap<>();
        named.query("SELECT id, question_id, body, is_correct, active FROM choices WHERE question_id IN (:ids)"
                        + (activeOnly ? " AND active" : "") + " ORDER BY question_id, sort_order",
                Map.of("ids", ids), rs -> {
                    out.computeIfAbsent(rs.getString("question_id"), k -> new ArrayList<>()).add(new Choice(
                            rs.getString("id"), rs.getString("body"), rs.getBoolean("is_correct"),
                            rs.getBoolean("active")));
                });
        return out;
    }

    private Map<String, Map<String, List<SourceView>>> sources(List<String> ids) {
        Map<String, Map<String, List<SourceView>>> out = new HashMap<>();
        named.query("""
                SELECT qs.question_id, qs.role, s.label, s.url, s.site
                FROM question_sources qs JOIN sources s ON s.id = qs.source_id
                WHERE qs.question_id IN (:ids) ORDER BY qs.question_id, qs.role, qs.sort_order
                """, Map.of("ids", ids), rs -> {
            out.computeIfAbsent(rs.getString("question_id"), k -> new LinkedHashMap<>())
                    .computeIfAbsent(rs.getString("role"), k -> new ArrayList<>())
                    .add(SourceView.of(rs.getString("label"), rs.getString("url"), rs.getString("site")));
        });
        return out;
    }

    public static Map<String, Question> byId(List<Question> questions) {
        return questions.stream().collect(Collectors.toMap(Question::id, q -> q, (a, b) -> a, LinkedHashMap::new));
    }
}
