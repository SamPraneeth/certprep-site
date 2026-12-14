package org.certprep.api.web;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonInclude;
import java.util.List;

/** What the API sends back. Null fields are left out of the JSON. */
public final class Views {

    private Views() {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SourceView(String label, String url, String site, String role, String checkedOn) {
        public static SourceView of(String label, String url, String site) {
            return new SourceView(label, url, site, null, null);
        }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record EligibilityView(String text, String url, String checkedOn, String notEligibleText,
            String notEligibleLabel, String notEligibleUrl) {
    }

    public record TaskView(String id, String name) {
    }

    public record DomainView(String id, String name, Integer weight, List<TaskView> tasks) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record SetView(String id, String kind, String name, int minutes, String description, int questionCount,
            int ownerCheckedCount) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ExamView(String id, String vendor, String name, String shortName, String code, String version,
            String effectiveOn, String retiresOn, String retiresNote, boolean retired, @JsonIgnore boolean active,
            String level, int minutes,
            Integer questionCount,
            Integer scoredCount, String questionCountNote, String passing, String price, String delivery,
            String questionTypes, String factsCheckedOn, EligibilityView eligibility, List<DomainView> domains,
            List<SetView> sets, List<SourceView> sources) {

        /**
         * Refuses new questions and attempts once the exam version has retired or has been taken out of the
         * catalog. Past results stay readable. Both use the exam-retired code, so the web app shows the reason.
         */
        public void requireOpen() {
            if (!active) {
                throw new org.certprep.api.web.ApiErrors.Conflict("This exam is no longer offered here, so it takes no "
                        + "new attempts. Earlier results can still be viewed.", "exam-retired");
            }
            if (retired) {
                throw new org.certprep.api.web.ApiErrors.Conflict("This exam version retired on " + retiresOn
                        + ", so it takes no new attempts. Earlier results can still be viewed.", "exam-retired");
            }
        }

        public ExamView withDetail(List<DomainView> d, List<SetView> s, List<SourceView> src) {
            return new ExamView(id, vendor, name, shortName, code, version, effectiveOn, retiresOn, retiresNote, retired, active,
                    level,
                    minutes, questionCount, scoredCount, questionCountNote, passing, price, delivery, questionTypes,
                    factsCheckedOn, eligibility, d, s, src);
        }
    }

    public record LabelView(String id, String title, String description) {
    }

    public record RoleView(String title, String text) {
    }

    public record ChoiceView(String id, String text) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record QuestionView(String id, String examId, String domainId, String domainName, String taskId,
            String taskName, String stem, RoleView role, int selectCount, List<ChoiceView> choices, LabelView label,
            boolean ownerChecked) {
    }

    public record SetQuestionsView(SetView set, List<QuestionView> questions) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record CheckView(String questionId, boolean correct, List<String> correctChoiceIds, String explanation,
            LabelView label, SourceView source, String evidenceHeading, List<SourceView> evidence) {
    }

    public record DomainResultView(String domainId, String name, int correct, int total, int percent) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record AnswerReviewView(String questionId, String domainId, String domainName, String taskName,
            String stem, RoleView role, List<ChoiceView> choices, List<String> chosenChoiceIds,
            List<String> correctChoiceIds, boolean correct, boolean flagged, boolean stillInBank, String explanation,
            LabelView label, SourceView source, String evidenceHeading, List<SourceView> evidence,
            boolean ownerChecked) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record AttemptView(long id, String examId, String examName, String examVersion, String mode, String setId,
            String setName, String domainId, String domainName, int correct, int total, int percent, int seconds,
            boolean timeUp, String finishedAt, List<DomainResultView> domains, List<AnswerReviewView> answers) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record DayItemView(int id, String title, String text, String checkedOn, List<String> exams,
            List<SourceView> sources) {
    }

    public record DaySectionView(String section, List<DayItemView> items) {
    }

    public record ExamDayView(List<DaySectionView> checklist, List<DayItemView> endRules,
            List<DayItemView> ifItHappens) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ArticleSummaryView(String id, String examId, String domainId, String domainName,
            List<TaskView> tasks, String title, int minutes, String status, String reviewedOn, String summary) {
    }

    public record ArticleSectionView(String heading, List<String> paragraphs, List<String> bullets) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ArticleView(String id, String examId, String domainId, String domainName, List<TaskView> tasks,
            String title, int minutes, String status, String reviewedOn, String summary,
            List<ArticleSectionView> sections, List<SourceView> sources) {
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record ExampleView(String id, String examId, String domainId, String domainName, String taskId,
            String taskName, String status, String title, String situation, String weak, String better, String why) {
    }
}
