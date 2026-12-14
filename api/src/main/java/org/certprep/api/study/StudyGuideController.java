package org.certprep.api.study;

import java.util.List;
import org.certprep.api.exam.ExamRepository;
import org.certprep.api.web.ApiErrors.NotFound;
import org.certprep.api.web.Views.ArticleSummaryView;
import org.certprep.api.web.Views.ArticleView;
import org.certprep.api.web.Views.ExampleView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The study guide: knowledge base articles and worked examples. Readable for every exam still in the catalog,
 * retired or not, since reading changes nothing.
 */
@RestController
class StudyGuideController {

    private final StudyGuideRepository study;
    private final ExamRepository exams;

    StudyGuideController(StudyGuideRepository study, ExamRepository exams) {
        this.study = study;
        this.exams = exams;
    }

    @GetMapping("/api/exams/{examId}/articles")
    List<ArticleSummaryView> articles(@PathVariable String examId, @RequestParam(required = false) String domain) {
        requireListed(examId);
        return study.articles(examId, domain);
    }

    @GetMapping("/api/articles/{articleId}")
    ArticleView article(@PathVariable String articleId) {
        ArticleView a = study.article(articleId).orElseThrow(() -> new NotFound("No article called " + articleId));
        requireListed(a.examId());
        return a;
    }

    @GetMapping("/api/exams/{examId}/examples")
    List<ExampleView> examples(@PathVariable String examId) {
        requireListed(examId);
        return study.examples(examId);
    }

    private void requireListed(String examId) {
        exams.find(examId).filter(e -> e.active()).orElseThrow(() -> new NotFound("No exam called " + examId));
    }
}
