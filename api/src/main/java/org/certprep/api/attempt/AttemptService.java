package org.certprep.api.attempt;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.certprep.api.auth.Owner;
import org.certprep.api.exam.ExamRepository;
import org.certprep.api.question.QuestionRepository;
import org.certprep.api.question.QuestionRepository.Filter;
import org.certprep.api.question.QuestionRepository.Question;
import org.certprep.api.web.ApiErrors.BadRequest;
import org.certprep.api.web.ApiErrors.NotFound;
import org.certprep.api.web.Views.ChoiceView;
import org.certprep.api.web.Views.AnswerReviewView;
import org.certprep.api.web.Views.AttemptView;
import org.certprep.api.web.Views.LabelView;
import org.certprep.api.web.Views.RoleView;
import org.certprep.api.web.Views.SourceView;
import org.certprep.api.web.Views.DomainResultView;
import org.certprep.api.web.Views.DomainView;
import org.certprep.api.web.Views.ExamView;
import org.certprep.api.web.Views.SetView;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

/** Checks a finished attempt, scores it on the server and saves it. */
@Service
public class AttemptService {

    static final int MAX_PRACTICE_ANSWERS = 50;

    /** Error code for answers that no longer match the question bank (a question or answer was changed). */
    public static final String STALE = "stale-questions";

    private final JdbcTemplate jdbc;
    private final ExamRepository exams;
    private final QuestionRepository questions;
    private final JsonMapper json = JsonMapper.builder().build();

    /** A question as it was shown in an attempt, kept with the answer (attempt_answers.snapshot). */
    record Snapshot(String domainId, String domainName, String taskName, String stem, RoleView role,
            List<SnapshotChoice> choices, String explanation, LabelView label, SourceView source,
            String evidenceHeading, List<SourceView> evidence) {

        static Snapshot of(Question q) {
            return new Snapshot(q.domainId(), q.domainName(), q.taskName(), q.stem(), q.role(),
                    q.choices().stream().map(c -> new SnapshotChoice(c.id(), c.text(), c.correct())).toList(),
                    q.explanation(), q.label(), q.source(), q.evidenceHeading(), q.evidence());
        }
    }

    record SnapshotChoice(String id, String text, boolean correct) {
    }

    public AttemptService(JdbcTemplate jdbc, ExamRepository exams, QuestionRepository questions) {
        this.jdbc = jdbc;
        this.exams = exams;
        this.questions = questions;
    }

    @Transactional
    public long save(AttemptRequest req, Owner owner) {
        if (!"exam".equals(req.mode()) && !"practice".equals(req.mode())) {
            throw new BadRequest("mode must be exam or practice");
        }
        ExamView exam = exams.find(req.examId()).orElseThrow(() -> new NotFound("No exam called " + req.examId()));
        exam.requireOpen();

        Map<String, Question> allowed;
        if ("exam".equals(req.mode())) {
            if (req.setId() == null) {
                throw new BadRequest("An exam attempt needs setId");
            }
            exams.set(exam.id(), req.setId()).orElseThrow(() -> new NotFound("No set called " + req.setId()));
            allowed = QuestionRepository.byId(questions.find(
                    new Filter(exam.id(), null, null, null, exams.setQuestionIds(exam.id(), req.setId()), true)));
        } else {
            if (req.domainId() == null) {
                throw new BadRequest("A practice attempt needs domainId");
            }
            exams.domain(exam.id(), req.domainId())
                    .orElseThrow(() -> new NotFound("No domain " + req.domainId() + " in " + exam.id()));
            if (req.answers().isEmpty() || req.answers().size() > MAX_PRACTICE_ANSWERS) {
                throw new BadRequest("A practice attempt needs 1 to " + MAX_PRACTICE_ANSWERS + " answers");
            }
            allowed = QuestionRepository.byId(questions.find(new Filter(exam.id(), req.domainId(), null, null,
                    req.answers().stream().map(AttemptRequest.Answer::questionId).toList(), true)));
        }

        // Answers in the order they were shown; in an exam, questions left out count as unanswered.
        Map<String, AttemptRequest.Answer> answers = new LinkedHashMap<>();
        for (AttemptRequest.Answer a : req.answers()) {
            Question q = allowed.get(a.questionId());
            if (q == null) {
                throw new BadRequest("Question " + a.questionId() + " is not part of this attempt", STALE);
            }
            if (answers.put(a.questionId(), a) != null) {
                throw new BadRequest("Question " + a.questionId() + " is answered twice");
            }
            Set<String> choiceIds = new HashSet<>(q.choices().stream().map(QuestionRepository.Choice::id).toList());
            if (!choiceIds.containsAll(a.chosen())) {
                throw new BadRequest("A chosen answer does not belong to question " + a.questionId(), STALE);
            }
        }
        if ("exam".equals(req.mode())) {
            for (String id : allowed.keySet()) {
                answers.putIfAbsent(id, new AttemptRequest.Answer(id, List.of(), false));
            }
        }

        List<Scorer.Item> items = answers.values().stream().map(a -> {
            Question q = allowed.get(a.questionId());
            return new Scorer.Item(q.id(), q.domainId(), new HashSet<>(q.correctChoiceIds()), new HashSet<>(a.chosen()));
        }).toList();
        Scorer.Result result = Scorer.score(items);

        var key = new GeneratedKeyHolder();
        jdbc.update(con -> {
            PreparedStatement ps = con.prepareStatement("""
                    INSERT INTO attempts (exam_id, exam_version, mode, set_id, domain_id, correct, total, seconds,
                                          time_up, finished_at, user_id, guest_key)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, exam.id());
            ps.setString(2, exam.version());
            ps.setString(3, req.mode());
            ps.setString(4, "exam".equals(req.mode()) ? req.setId() : null);
            ps.setString(5, "practice".equals(req.mode()) ? req.domainId() : null);
            ps.setInt(6, result.correct());
            ps.setInt(7, result.total());
            ps.setInt(8, req.seconds());
            ps.setBoolean(9, req.isTimeUp());
            ps.setTimestamp(10, Timestamp.from(Instant.now()));
            ps.setObject(11, owner.userId());
            ps.setString(12, owner.signedIn() ? null : owner.guestKey());
            return ps;
        }, key);
        long attemptId = key.getKey().longValue();

        for (Scorer.DomainScore d : result.domains()) {
            jdbc.update("INSERT INTO attempt_domains (attempt_id, domain_id, correct, total) VALUES (?, ?, ?, ?)",
                    attemptId, d.domainId(), d.correct(), d.total());
        }
        int order = 0;
        for (Scorer.Scored s : result.items()) {
            String qid = s.item().questionId();
            // allowed holds only the choices still in the bank, which are the ones that were shown.
            String snapshot = json.writeValueAsString(Snapshot.of(allowed.get(qid)));
            jdbc.update("INSERT INTO attempt_answers (attempt_id, question_id, sort_order, is_correct, flagged, snapshot) "
                    + "VALUES (?, ?, ?, ?, ?, ?)", attemptId, qid, order++, s.correct(), answers.get(qid).isFlagged(),
                    snapshot);
            for (String choiceId : new LinkedHashSet<>(answers.get(qid).chosen())) {
                jdbc.update("INSERT INTO attempt_answer_choices (attempt_id, question_id, choice_id) VALUES (?, ?, ?)",
                        attemptId, qid, choiceId);
            }
        }
        return attemptId;
    }

    /**
     * The attempt if the caller may see it: their own (account or guest browser), or one saved before
     * sign-in existed (no owner at all), which anyone with its address can still open.
     */
    public Optional<AttemptView> find(long id, Owner owner) {
        List<Map<String, Object>> rows = jdbc.queryForList("SELECT * FROM attempts WHERE id = ?", id);
        if (rows.isEmpty() || !visibleTo(rows.get(0), owner)) {
            return Optional.empty();
        }
        return Optional.of(view(id, rows.get(0)));
    }

    private static boolean visibleTo(Map<String, Object> row, Owner owner) {
        Object userId = row.get("user_id");
        Object guestKey = row.get("guest_key");
        if (userId == null && guestKey == null) {
            return true;
        }
        if (userId != null) {
            return owner.signedIn() && ((Number) userId).longValue() == owner.userId();
        }
        return !owner.signedIn() && guestKey.equals(owner.guestKey());
    }

    /** How many attempts this guest browser has saved. */
    public int countGuest(String guestKey) {
        return guestKey == null ? 0 : jdbc.queryForObject(
                "SELECT COUNT(*) FROM attempts WHERE guest_key = ? AND user_id IS NULL", Integer.class, guestKey);
    }

    /** Gives every attempt of this guest browser to the account. Returns how many moved. */
    @Transactional
    public int moveGuestToUser(String guestKey, long userId) {
        return guestKey == null ? 0 : jdbc.update(
                "UPDATE attempts SET user_id = ?, guest_key = NULL WHERE guest_key = ? AND user_id IS NULL",
                userId, guestKey);
    }

    private AttemptView view(long id, Map<String, Object> a) {
        String examId = (String) a.get("exam_id");
        ExamView exam = exams.find(examId).orElseThrow();
        Map<String, DomainView> domains = new LinkedHashMap<>();
        exams.domains(examId).forEach(d -> domains.put(d.id(), d));

        List<DomainResultView> domainResults = new ArrayList<>();
        Map<String, int[]> tallies = new HashMap<>();
        jdbc.query("SELECT domain_id, correct, total FROM attempt_domains WHERE attempt_id = ?", rs -> {
            tallies.put(rs.getString("domain_id"), new int[] {rs.getInt("correct"), rs.getInt("total")});
        }, id);
        for (DomainView d : domains.values()) {
            int[] t = tallies.get(d.id());
            if (t != null) {
                domainResults.add(new DomainResultView(d.id(), d.name(), t[0], t[1], percent(t[0], t[1])));
            }
        }

        Map<String, List<String>> chosen = new HashMap<>();
        jdbc.query("SELECT question_id, choice_id FROM attempt_answer_choices WHERE attempt_id = ? ORDER BY choice_id",
                rs -> {
                    chosen.computeIfAbsent(rs.getString("question_id"), k -> new ArrayList<>()).add(rs.getString("choice_id"));
                }, id);
        List<Map<String, Object>> answerRows = jdbc.queryForList(
                "SELECT question_id, is_correct, flagged, snapshot FROM attempt_answers WHERE attempt_id = ? ORDER BY sort_order",
                id);
        Map<String, Question> qs = QuestionRepository.byId(questions.find(new Filter(null, null, null, null,
                answerRows.stream().map(r -> (String) r.get("question_id")).toList(), false)));
        List<AnswerReviewView> answers = new ArrayList<>();
        for (Map<String, Object> r : answerRows) {
            Question q = qs.get((String) r.get("question_id"));
            List<String> picked = chosen.getOrDefault(q.id(), List.of());
            Object saved = r.get("snapshot");
            answers.add(saved == null
                    ? currentReview(q, picked, bool(r.get("is_correct")), bool(r.get("flagged")))
                    : snapshotReview(q, json.readValue(text(saved), Snapshot.class), picked,
                            bool(r.get("is_correct")), bool(r.get("flagged"))));
        }

        String setId = (String) a.get("set_id");
        String domainId = (String) a.get("domain_id");
        String setName = setId == null ? null : exams.set(examId, setId).map(SetView::name).orElse(setId);
        String domainName = domainId == null ? null : Optional.ofNullable(domains.get(domainId)).map(DomainView::name).orElse(domainId);
        int correct = ((Number) a.get("correct")).intValue();
        int total = ((Number) a.get("total")).intValue();
        return new AttemptView(id, examId, exam.name(), (String) a.get("exam_version"),
                (String) a.get("mode"), setId, setName, domainId, domainName, correct, total, percent(correct, total),
                ((Number) a.get("seconds")).intValue(), bool(a.get("time_up")), instant(a.get("finished_at")),
                domainResults, answers);
    }

    /** The question as it was shown, from the copy saved with the answer. */
    private static AnswerReviewView snapshotReview(Question current, Snapshot s, List<String> picked, boolean correct,
            boolean flagged) {
        // Review shows choices in a fixed order that hides which one is right (ordered by opaque id).
        var choices = s.choices().stream().map(c -> new ChoiceView(c.id(), c.text()))
                .sorted((x, y) -> x.id().compareTo(y.id())).toList();
        var right = s.choices().stream().filter(SnapshotChoice::correct).map(SnapshotChoice::id).toList();
        return new AnswerReviewView(current.id(), s.domainId(), s.domainName(), s.taskName(), s.stem(), s.role(),
                choices, picked, right, correct, flagged, current.active(), s.explanation(), s.label(), s.source(),
                s.evidenceHeading(), s.evidence());
    }

    /** Answers saved before snapshots existed: shown from the current content. */
    private static AnswerReviewView currentReview(Question q, List<String> picked, boolean correct, boolean flagged) {
        // Answers since taken out of the bank are shown only if this attempt picked them.
        var shown = q.choices().stream().filter(c -> c.active() || picked.contains(c.id())).toList();
        var choices = shown.stream().map(c -> new ChoiceView(c.id(), c.text()))
                .sorted((x, y) -> x.id().compareTo(y.id())).toList();
        var right = shown.stream().filter(c -> c.correct() && c.active()).map(QuestionRepository.Choice::id).toList();
        return new AnswerReviewView(q.id(), q.domainId(), q.domainName(), q.taskName(), q.stem(), q.role(), choices,
                picked, right, correct, flagged, q.active(), q.explanation(), q.label(), q.source(),
                q.evidenceHeading(), q.evidence());
    }

    private static String text(Object o) {
        if (o instanceof java.sql.Clob clob) {
            try {
                return clob.getSubString(1, (int) clob.length());
            } catch (java.sql.SQLException e) {
                throw new IllegalStateException(e);
            }
        }
        return String.valueOf(o);
    }

    /** Newest first, without the per-question review. */
    public List<AttemptView> recent(String examId, int limit, Owner owner) {
        String who;
        Object key;
        if (owner.signedIn()) {
            who = "user_id = ?";
            key = owner.userId();
        } else if (owner.guestKey() != null) {
            who = "guest_key = ? AND user_id IS NULL";
            key = owner.guestKey();
        } else {
            return List.of();
        }
        List<Long> ids = examId == null
                ? jdbc.queryForList("SELECT id FROM attempts WHERE " + who + " ORDER BY id DESC LIMIT ?", Long.class,
                        key, limit)
                : jdbc.queryForList("SELECT id FROM attempts WHERE " + who + " AND exam_id = ? ORDER BY id DESC LIMIT ?",
                        Long.class, key, examId, limit);
        return ids.stream().map(i -> find(i, owner).orElseThrow()).map(v -> new AttemptView(v.id(), v.examId(),
                v.examName(), v.examVersion(), v.mode(), v.setId(), v.setName(), v.domainId(), v.domainName(),
                v.correct(), v.total(), v.percent(), v.seconds(), v.timeUp(), v.finishedAt(), v.domains(), null))
                .toList();
    }

    private static int percent(int correct, int total) {
        return total == 0 ? 0 : (int) Math.round(100.0 * correct / total);
    }

    private static boolean bool(Object o) {
        return o instanceof Boolean b ? b : o instanceof Number n && n.intValue() != 0;
    }

    private static String instant(Object o) {
        if (o instanceof Timestamp t) {
            return t.toInstant().toString();
        }
        if (o instanceof java.time.LocalDateTime l) {
            return Timestamp.valueOf(l).toInstant().toString();
        }
        return String.valueOf(o);
    }
}
