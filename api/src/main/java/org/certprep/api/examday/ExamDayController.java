package org.certprep.api.examday;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.certprep.api.web.Views.DayItemView;
import org.certprep.api.web.Views.DaySectionView;
import org.certprep.api.web.Views.ExamDayView;
import org.certprep.api.web.Views.SourceView;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Exam-day checklist and rules. Every item carries its vendor source and the date it was last checked. */
@RestController
class ExamDayController {

    private final JdbcTemplate jdbc;

    ExamDayController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private record Item(int id, String kind, String section, DayItemView view) {
    }

    @GetMapping("/api/exam-day")
    ExamDayView examDay(@RequestParam(required = false) String examId) {
        Map<Integer, List<String>> exams = new HashMap<>();
        jdbc.query("SELECT item_id, exam_id FROM exam_day_item_exams ORDER BY exam_id", rs -> {
            exams.computeIfAbsent(rs.getInt("item_id"), k -> new ArrayList<>()).add(rs.getString("exam_id"));
        });
        Map<Integer, List<SourceView>> sources = new HashMap<>();
        jdbc.query("""
                SELECT i.item_id, s.label, s.url, s.site FROM exam_day_item_sources i
                JOIN sources s ON s.id = i.source_id ORDER BY i.item_id, i.sort_order
                """, rs -> {
            sources.computeIfAbsent(rs.getInt("item_id"), k -> new ArrayList<>())
                    .add(SourceView.of(rs.getString("label"), rs.getString("url"), rs.getString("site")));
        });
        List<Item> items = jdbc.query("SELECT * FROM exam_day_items ORDER BY sort_order", (rs, n) -> {
            int id = rs.getInt("id");
            var checked = rs.getDate("checked_on");
            return new Item(id, rs.getString("kind"), rs.getString("section_name"), new DayItemView(id,
                    rs.getString("title"), rs.getString("body"), checked == null ? null : checked.toLocalDate().toString(),
                    exams.getOrDefault(id, List.of()), sources.getOrDefault(id, List.of())));
        });

        Map<String, List<DayItemView>> sections = new LinkedHashMap<>();
        List<DayItemView> endRules = new ArrayList<>();
        List<DayItemView> ifItHappens = new ArrayList<>();
        for (Item item : items) {
            List<String> itemExams = item.view().exams();
            if (examId != null && !itemExams.isEmpty() && !itemExams.contains(examId)) {
                continue;
            }
            switch (item.kind()) {
                case "checklist" -> sections.computeIfAbsent(item.section(), k -> new ArrayList<>()).add(item.view());
                case "end-rule" -> endRules.add(item.view());
                default -> ifItHappens.add(item.view());
            }
        }
        List<DaySectionView> checklist = sections.entrySet().stream()
                .map(e -> new DaySectionView(e.getKey(), e.getValue())).toList();
        return new ExamDayView(checklist, endRules, ifItHappens);
    }
}
