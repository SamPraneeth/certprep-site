package org.certprep.api.question;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.concurrent.ThreadLocalRandom;
import org.certprep.api.exam.ExamRepository;
import org.certprep.api.question.QuestionRepository.Filter;
import org.certprep.api.question.QuestionRepository.Question;
import org.certprep.api.web.ApiErrors.BadRequest;
import org.certprep.api.web.ApiErrors.NotFound;
import org.certprep.api.web.Views.ChoiceView;
import org.certprep.api.web.Views.ExamView;
import org.certprep.api.web.Views.CheckView;
import org.certprep.api.web.Views.QuestionView;
import org.certprep.api.web.Views.SetQuestionsView;
import org.certprep.api.web.Views.SetView;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** Serves questions without their answers, and checks one answer at a time for practice. */
@RestController
class QuestionController {

    static final int MAX_PRACTICE = 50;

    private final QuestionRepository questions;
    private final ExamRepository exams;

    QuestionController(QuestionRepository questions, ExamRepository exams) {
        this.questions = questions;
        this.exams = exams;
    }

    @GetMapping("/api/exams/{examId}/questions")
    List<QuestionView> byExam(@PathVariable String examId, @RequestParam(required = false) String domain,
            @RequestParam(required = false) String task) {
        requireExam(examId).requireOpen();
        return views(questions.find(new Filter(examId, domain, task, null, null, true)));
    }

    @GetMapping("/api/exams/{examId}/sets/{setId}/questions")
    SetQuestionsView bySet(@PathVariable String examId, @PathVariable String setId) {
        requireExam(examId).requireOpen();
        SetView set = exams.set(examId, setId).orElseThrow(() -> new NotFound("No set called " + setId));
        List<Question> list = new ArrayList<>(questions.find(
                new Filter(examId, null, null, null, exams.setQuestionIds(examId, setId), true)));
        Collections.shuffle(list, ThreadLocalRandom.current());
        return new SetQuestionsView(set, views(list));
    }

    @GetMapping("/api/exams/{examId}/domains/{domainId}/practice")
    List<QuestionView> practice(@PathVariable String examId, @PathVariable String domainId,
            @RequestParam(required = false) String task, @RequestParam(defaultValue = "10") int count) {
        requireExam(examId).requireOpen();
        exams.domain(examId, domainId).orElseThrow(() -> new NotFound("No domain " + domainId + " in " + examId));
        if (count < 1 || count > MAX_PRACTICE) {
            throw new BadRequest("count must be between 1 and " + MAX_PRACTICE);
        }
        List<Question> pool = new ArrayList<>(questions.find(new Filter(examId, domainId, task, null, null, true)));
        Collections.shuffle(pool, ThreadLocalRandom.current());
        return views(pool.subList(0, Math.min(count, pool.size())));
    }

    record CheckRequest(@NotNull @Size(max = 8) List<String> choiceIds) {
    }

    @PostMapping("/api/questions/{questionId}/check")
    CheckView check(@PathVariable String questionId, @Valid @RequestBody CheckRequest request) {
        // Only answers still in the bank count, so an edited answer's old wording can never be "right".
        Question q = questions.find(new Filter(null, null, null, null, List.of(questionId), true)).stream().findFirst()
                .orElseThrow(() -> new NotFound("No question called " + questionId));
        var allowed = new HashSet<>(q.choices().stream().map(QuestionRepository.Choice::id).toList());
        if (!allowed.containsAll(request.choiceIds())) {
            throw new BadRequest("A chosen answer does not belong to question " + questionId);
        }
        boolean correct = !request.choiceIds().isEmpty()
                && new HashSet<>(request.choiceIds()).equals(new HashSet<>(q.correctChoiceIds()));
        return new CheckView(q.id(), correct, q.correctChoiceIds(), q.explanation(), q.label(), q.source(),
                q.evidenceHeading(), q.evidence());
    }

    private ExamView requireExam(String examId) {
        return exams.find(examId).orElseThrow(() -> new NotFound("No exam called " + examId));
    }

    /** Public view of a question: choices in a fresh random order, no answer key. */
    static QuestionView view(Question q) {
        List<ChoiceView> choices = new ArrayList<>(q.choiceViews());
        Collections.shuffle(choices, ThreadLocalRandom.current());
        return new QuestionView(q.id(), q.examId(), q.domainId(), q.domainName(), q.taskId(), q.taskName(), q.stem(),
                q.role(), q.correctChoiceIds().size(), choices, q.label(), q.ownerChecked());
    }

    private static List<QuestionView> views(List<Question> list) {
        return list.stream().map(QuestionController::view).toList();
    }
}
