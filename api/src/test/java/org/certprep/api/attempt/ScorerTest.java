package org.certprep.api.attempt;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

class ScorerTest {

    private static Scorer.Item item(String questionId, String domainId, Set<String> correct, Set<String> chosen) {
        return new Scorer.Item(questionId, domainId, correct, chosen);
    }

    @Test
    void singleAnswerQuestionIsRightOnlyWhenTheRightChoiceIsPicked() {
        Scorer.Result result = Scorer.score(List.of(
                item("q1", "1", Set.of("a"), Set.of("a")),
                item("q2", "1", Set.of("c"), Set.of("d"))));

        assertThat(result.correct()).isEqualTo(1);
        assertThat(result.total()).isEqualTo(2);
        assertThat(result.items()).extracting(Scorer.Scored::correct).containsExactly(true, false);
    }

    @Test
    void multipleResponseQuestionNeedsEveryRightChoiceAndNothingElse() {
        Scorer.Result result = Scorer.score(List.of(
                item("all", "1", Set.of("a", "b"), Set.of("b", "a")),
                item("partial", "1", Set.of("a", "b"), Set.of("a")),
                item("extra", "1", Set.of("a", "b"), Set.of("a", "b", "c"))));

        assertThat(result.items()).extracting(Scorer.Scored::correct).containsExactly(true, false, false);
    }

    @Test
    void unansweredQuestionCountsAsWrong() {
        Scorer.Result result = Scorer.score(List.of(item("q1", "1", Set.of("a"), Set.of())));

        assertThat(result.correct()).isZero();
        assertThat(result.total()).isEqualTo(1);
    }

    @Test
    void resultsAreSplitByDomainInTheOrderDomainsFirstAppear() {
        Scorer.Result result = Scorer.score(List.of(
                item("q1", "2", Set.of("a"), Set.of("a")),
                item("q2", "1", Set.of("a"), Set.of("b")),
                item("q3", "2", Set.of("a"), Set.of("b")),
                item("q4", "1", Set.of("a"), Set.of("a"))));

        assertThat(result.domains()).containsExactly(
                new Scorer.DomainScore("2", 1, 2),
                new Scorer.DomainScore("1", 1, 2));
    }

    @Test
    void percentIsRoundedToAWholeNumberAndZeroWhenThereAreNoQuestions() {
        Scorer.Result twoOfThree = Scorer.score(List.of(
                item("q1", "1", Set.of("a"), Set.of("a")),
                item("q2", "1", Set.of("a"), Set.of("a")),
                item("q3", "1", Set.of("a"), Set.of())));

        assertThat(twoOfThree.percent()).isEqualTo(67);
        assertThat(Scorer.score(List.of()).percent()).isZero();
    }
}
