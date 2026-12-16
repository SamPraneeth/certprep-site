package org.certprep.api.exam;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import com.jayway.jsonpath.JsonPath;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.certprep.api.auth.TestAccounts;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

/**
 * Every full mock exam must follow the exam guide's domain weights.
 *
 * <p>Target per domain: weight% of the mock's question count, rounded with the largest-remainder
 * method (round every share down, then give the leftover questions to the domains with the largest
 * fractions; a tie goes to the lower domain number). For CCAO-F (70 questions; weights 15, 20, 15,
 * 18, 15, 17) that is D1 11, D2 14, D3 10, D4 13, D5 10, D6 12.
 *
 * <p>Threshold: each domain may be at most {@value #TOLERANCE} question away from its target.
 * Exact shares such as 10.5 can't be hit with whole questions, so a mock may round a tie the
 * other way (full 2 has D1 10 and D5 11) and still pass.
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class FullMockBalanceTest {

    static final int TOLERANCE = 1;

    @Autowired
    WebApplicationContext context;

    /** Every page but home needs a sign-in, so these tests act as one signed-in account. */
    MockMvc mvc;

    @Autowired
    JdbcTemplate jdbc;

    @BeforeEach
    void signIn() {
        mvc = TestAccounts.mvcSignedIn(context, jdbc);
    }

    @Test
    void largestRemainderTargetsForTheClaudeExam() {
        Map<String, Integer> weights = new LinkedHashMap<>();
        weights.put("1", 15);
        weights.put("2", 20);
        weights.put("3", 15);
        weights.put("4", 18);
        weights.put("5", 15);
        weights.put("6", 17);
        assertThat(targets(weights, 70)).containsExactly(Map.entry("1", 11), Map.entry("2", 14), Map.entry("3", 10),
                Map.entry("4", 13), Map.entry("5", 10), Map.entry("6", 12));
    }

    @Test
    void everyFullMockFollowsTheDomainWeights() throws Exception {
        String exams = mvc.perform(get("/api/exams")).andReturn().getResponse().getContentAsString();
        List<String> examIds = JsonPath.read(exams, "$[*].id");
        int checked = 0;
        for (String examId : examIds) {
            String detail = mvc.perform(get("/api/exams/" + examId)).andReturn().getResponse().getContentAsString();
            List<Map<String, Object>> domains = JsonPath.read(detail, "$.domains");
            Map<String, Integer> weights = new LinkedHashMap<>();
            domains.forEach(d -> weights.put((String) d.get("id"), (Integer) d.get("weight")));
            List<String> fullSets = JsonPath.read(detail, "$.sets[?(@.kind == 'full')].id");
            for (String setId : fullSets) {
                String body = mvc.perform(get("/api/exams/" + examId + "/sets/" + setId + "/questions"))
                        .andReturn().getResponse().getContentAsString();
                List<String> served = JsonPath.read(body, "$.questions[*].domainId");
                assertThat(served).as("%s %s questions", examId, setId).isNotEmpty();
                if (examId.equals("ccao-f")) {
                    assertThat(served).as("%s %s questions", examId, setId).hasSize(70);
                }
                Map<String, Integer> actual = new LinkedHashMap<>();
                weights.keySet().forEach(d -> actual.put(d, 0));
                served.forEach(d -> actual.merge(d, 1, Integer::sum));
                Map<String, Integer> target = targets(weights, served.size());
                for (String d : weights.keySet()) {
                    assertThat(Math.abs(actual.get(d) - target.get(d)))
                            .as("%s %s domain %s: %s questions, target %s (all: %s)", examId, setId, d,
                                    actual.get(d), target.get(d), actual)
                            .isLessThanOrEqualTo(TOLERANCE);
                }
                checked++;
            }
        }
        assertThat(checked).as("full mocks checked").isGreaterThanOrEqualTo(2);
    }

    /** Largest-remainder rounding of weight% x total; ties go to the domain listed first. */
    static Map<String, Integer> targets(Map<String, Integer> weights, int total) {
        int weightSum = weights.values().stream().mapToInt(Integer::intValue).sum();
        Map<String, Integer> out = new LinkedHashMap<>();
        List<String> order = new ArrayList<>(weights.keySet());
        Map<String, Double> fraction = new LinkedHashMap<>();
        int given = 0;
        for (String d : order) {
            double exact = (double) weights.get(d) * total / weightSum;
            int floor = (int) Math.floor(exact);
            out.put(d, floor);
            fraction.put(d, exact - floor);
            given += floor;
        }
        List<String> byFraction = new ArrayList<>(order);
        byFraction.sort(Comparator.comparingDouble((String d) -> -fraction.get(d)).thenComparingInt(order::indexOf));
        for (int i = 0; i < total - given; i++) {
            out.merge(byFraction.get(i), 1, Integer::sum);
        }
        return out;
    }
}
