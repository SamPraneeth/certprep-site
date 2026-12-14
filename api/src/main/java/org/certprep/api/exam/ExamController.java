package org.certprep.api.exam;

import java.util.List;
import org.certprep.api.web.ApiErrors.NotFound;
import org.certprep.api.web.Views.ExamView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/exams")
class ExamController {

    private final ExamRepository exams;

    ExamController(ExamRepository exams) {
        this.exams = exams;
    }

    @GetMapping
    List<ExamView> list() {
        return exams.findAll();
    }

    @GetMapping("/{examId}")
    ExamView detail(@PathVariable String examId) {
        return exams.findDetail(examId).orElseThrow(() -> new NotFound("No exam called " + examId));
    }
}
