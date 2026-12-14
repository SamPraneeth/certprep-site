package org.certprep.api.content;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;

/** The shape of the JSON files in the content folder. Fields the API doesn't use are ignored. */
public final class ContentFiles {

    private ContentFiles() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Catalog(String checkedOn, List<Exam> exams) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Exam(String id, String vendor, String name, @JsonProperty("short") String shortName, String code,
            String version, String effective, String retires, String retiresNote, String level, Integer questions,
            Integer scored, int minutes, String passing, String price, String delivery, String questionTypes,
            String eligibility, String eligibilitySource, String eligibilityCheckedOn, NotEligible notEligible,
            String questionsNote, FactSource questionsSource, FactSource minutesSource, List<Source> sources,
            List<Domain> domains) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record NotEligible(String text, String label, String url, String source) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record FactSource(String label, String url, String checkedOn) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Source(String label, String url, String site) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Domain(String id, String name, Integer weight, List<Task> tasks) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Task(String id, String name) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SetsFile(List<QuestionSet> sets) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record QuestionSet(String id, String exam, String kind, String name, List<String> from,
            List<String> questions, int minutes, String desc) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record QuestionFile(String exam, String examVersion, List<Question> questions) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Question(String id, String exam, String examVersion, String set, String domain, String task,
            String stem, Role role, List<String> correct, List<String> wrong, String why, String status,
            String origin, Source source, String checkedBy, String checkedOn, List<Source> evidence, Review review) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Role(String title, String text) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Review(String result, String on, String note) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ExamDayFile(String checkedOn, String note, List<ChecklistGroup> checklist, List<EndRule> endRules,
            List<IfItHappens> ifItHappens) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ChecklistGroup(String when, List<ChecklistItem> items) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ChecklistItem(String text, List<String> exams, Source source, String checkedOn) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record EndRule(String rule, String detail, List<String> exams, List<Source> sources, String checkedOn) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record IfItHappens(String text, List<String> exams, Source source, String checkedOn) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record OwnerChecksFile(List<OwnerCheck> checked) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record OwnerCheck(String id, String on) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ArticlesFile(List<Article> articles) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Article(String id, String exam, String domain, List<String> tasks, String title, int minutes,
            String status, String reviewed, String summary, List<Section> sections, List<Source> sources) {
    }

    /** h = heading, p = paragraphs, list = bullet points. */
    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Section(String h, List<String> p, List<String> list) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ExamplesFile(List<Example> examples) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Example(String id, String exam, String domain, String task, String status, String title,
            String situation, String before, String after, String why) {
    }
}
