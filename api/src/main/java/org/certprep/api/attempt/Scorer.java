package org.certprep.api.attempt;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Scores answers. A question is right only when the chosen set equals the right set exactly. */
public final class Scorer {

    private Scorer() {
    }

    public record Item(String questionId, String domainId, Set<String> correctChoiceIds, Set<String> chosenChoiceIds) {
    }

    public record Scored(Item item, boolean correct) {
    }

    public record DomainScore(String domainId, int correct, int total) {
    }

    public record Result(List<Scored> items, int correct, int total, List<DomainScore> domains) {
        public int percent() {
            return total == 0 ? 0 : (int) Math.round(100.0 * correct / total);
        }
    }

    public static Result score(List<Item> items) {
        List<Scored> scored = new ArrayList<>();
        Map<String, int[]> byDomain = new LinkedHashMap<>();
        int correct = 0;
        for (Item item : items) {
            boolean ok = !item.chosenChoiceIds().isEmpty() && item.chosenChoiceIds().equals(item.correctChoiceIds());
            scored.add(new Scored(item, ok));
            int[] tally = byDomain.computeIfAbsent(item.domainId(), d -> new int[2]);
            tally[1]++;
            if (ok) {
                tally[0]++;
                correct++;
            }
        }
        List<DomainScore> domains = byDomain.entrySet().stream()
                .map(e -> new DomainScore(e.getKey(), e.getValue()[0], e.getValue()[1]))
                .toList();
        return new Result(List.copyOf(scored), correct, items.size(), domains);
    }
}
