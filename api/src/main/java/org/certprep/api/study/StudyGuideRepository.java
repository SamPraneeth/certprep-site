package org.certprep.api.study;

import java.sql.Date;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.certprep.api.web.Views.ArticleSectionView;
import org.certprep.api.web.Views.ArticleSummaryView;
import org.certprep.api.web.Views.ArticleView;
import org.certprep.api.web.Views.ExampleView;
import org.certprep.api.web.Views.SourceView;
import org.certprep.api.web.Views.TaskView;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/** Reads the study guide: knowledge base articles and worked examples. Only active ones are shown. */
@Repository
public class StudyGuideRepository {

    private static final String ARTICLE = """
            SELECT a.id, a.exam_id, a.domain_id, d.name AS domain_name, a.title, a.minutes, a.status, a.reviewed_on,
                   a.summary
            FROM articles a JOIN exam_domains d ON d.exam_id = a.exam_id AND d.id = a.domain_id
            WHERE a.active
            """;

    private final JdbcTemplate jdbc;

    public StudyGuideRepository(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public List<ArticleSummaryView> articles(String examId, String domainId) {
        Map<String, List<TaskView>> tasks = tasks(examId);
        String sql = ARTICLE + " AND a.exam_id = ?" + (domainId == null ? "" : " AND a.domain_id = ?")
                + " ORDER BY d.sort_order, a.sort_order";
        Object[] args = domainId == null ? new Object[] {examId} : new Object[] {examId, domainId};
        return jdbc.query(sql, (rs, n) -> new ArticleSummaryView(rs.getString("id"), rs.getString("exam_id"),
                rs.getString("domain_id"), rs.getString("domain_name"), tasks.getOrDefault(rs.getString("id"), List.of()),
                rs.getString("title"), rs.getInt("minutes"), rs.getString("status"), day(rs.getDate("reviewed_on")),
                rs.getString("summary")), args);
    }

    public Optional<ArticleView> article(String id) {
        return jdbc.query(ARTICLE + " AND a.id = ?", (rs, n) -> {
            String examId = rs.getString("exam_id");
            return new ArticleView(rs.getString("id"), examId, rs.getString("domain_id"), rs.getString("domain_name"),
                    tasks(examId).getOrDefault(id, List.of()), rs.getString("title"), rs.getInt("minutes"),
                    rs.getString("status"), day(rs.getDate("reviewed_on")), rs.getString("summary"), sections(id),
                    sources(id));
        }, id).stream().findFirst();
    }

    public List<ExampleView> examples(String examId) {
        return jdbc.query("""
                SELECT x.id, x.exam_id, x.domain_id, d.name AS domain_name, x.task_id, t.name AS task_name, x.status,
                       x.title, x.situation, x.weak_text, x.better_text, x.why
                FROM worked_examples x
                JOIN exam_domains d ON d.exam_id = x.exam_id AND d.id = x.domain_id
                LEFT JOIN exam_tasks t ON t.exam_id = x.exam_id AND t.id = x.task_id
                WHERE x.active AND x.exam_id = ?
                ORDER BY x.sort_order
                """, (rs, n) -> new ExampleView(rs.getString("id"), rs.getString("exam_id"), rs.getString("domain_id"),
                rs.getString("domain_name"), rs.getString("task_id"), rs.getString("task_name"), rs.getString("status"),
                rs.getString("title"), rs.getString("situation"), rs.getString("weak_text"),
                rs.getString("better_text"), rs.getString("why")), examId);
    }

    private Map<String, List<TaskView>> tasks(String examId) {
        Map<String, List<TaskView>> out = new HashMap<>();
        jdbc.query("""
                SELECT at.article_id, t.id, t.name FROM article_tasks at
                JOIN exam_tasks t ON t.exam_id = at.exam_id AND t.id = at.task_id
                WHERE at.exam_id = ? ORDER BY at.article_id, at.sort_order
                """, rs -> {
            out.computeIfAbsent(rs.getString("article_id"), k -> new ArrayList<>())
                    .add(new TaskView(rs.getString("id"), rs.getString("name")));
        }, examId);
        return out;
    }

    private List<ArticleSectionView> sections(String articleId) {
        Map<Integer, String> headings = new LinkedHashMap<>();
        jdbc.query("SELECT sort_order, heading FROM article_sections WHERE article_id = ? ORDER BY sort_order",
                rs -> {
                    headings.put(rs.getInt("sort_order"), rs.getString("heading"));
                }, articleId);
        Map<Integer, List<String>> paragraphs = new HashMap<>();
        Map<Integer, List<String>> bullets = new HashMap<>();
        jdbc.query("SELECT section_order, kind, body FROM article_section_items WHERE article_id = ? "
                + "ORDER BY section_order, sort_order", rs -> {
                    var target = "bullet".equals(rs.getString("kind")) ? bullets : paragraphs;
                    target.computeIfAbsent(rs.getInt("section_order"), k -> new ArrayList<>()).add(rs.getString("body"));
                }, articleId);
        List<ArticleSectionView> out = new ArrayList<>();
        headings.forEach((order, heading) -> out.add(new ArticleSectionView(heading,
                paragraphs.getOrDefault(order, List.of()), bullets.getOrDefault(order, List.of()))));
        return out;
    }

    private List<SourceView> sources(String articleId) {
        return jdbc.query("""
                SELECT s.label, s.url, s.site FROM article_sources a JOIN sources s ON s.id = a.source_id
                WHERE a.article_id = ? ORDER BY a.sort_order
                """, (rs, n) -> SourceView.of(rs.getString("label"), rs.getString("url"), rs.getString("site")),
                articleId);
    }

    private static String day(Date d) {
        return d == null ? null : d.toLocalDate().toString();
    }
}
