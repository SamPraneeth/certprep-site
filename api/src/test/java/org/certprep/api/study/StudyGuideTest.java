package org.certprep.api.study;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.hasSize;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.startsWith;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.nio.file.Files;
import java.nio.file.Path;
import org.certprep.api.content.ContentLoader;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;

/** The study guide from the old static site: 10 knowledge base articles and 6 worked examples. */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class StudyGuideTest {

    @Autowired
    JdbcTemplate jdbc;

    @Autowired
    MockMvc mvc;

    @Value("${certprep.content.dir}")
    String contentDir;

    private int count(String sql) {
        return jdbc.queryForObject(sql, Integer.class);
    }

    @Test
    void loadsTheTenArticlesAndSixExamples() {
        assertThat(count("SELECT COUNT(*) FROM articles WHERE active AND exam_id = 'ccao-f'")).isEqualTo(6);
        assertThat(count("SELECT COUNT(*) FROM articles WHERE active AND exam_id = 'clf-c02'")).isEqualTo(4);
        assertThat(count("SELECT COUNT(*) FROM worked_examples WHERE active")).isEqualTo(6);
        assertThat(count("SELECT COUNT(*) FROM articles a WHERE NOT EXISTS "
                + "(SELECT 1 FROM article_sections s WHERE s.article_id = a.id)")).isZero();
    }

    @Test
    void listsAnExamsArticlesInDomainOrderWithoutTheirText() throws Exception {
        mvc.perform(get("/api/exams/ccao-f/articles"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(6)))
                .andExpect(jsonPath("$[0].id").value("ccaof-d1-prompting"))
                .andExpect(jsonPath("$[0].domainId").value("1"))
                .andExpect(jsonPath("$[0].domainName").value("Task definition and prompting"))
                .andExpect(jsonPath("$[0].tasks", hasSize(3)))
                .andExpect(jsonPath("$[0].tasks[0].id").value("1.1"))
                .andExpect(jsonPath("$[0].minutes").value(5))
                .andExpect(jsonPath("$[0].summary", startsWith("Strong prompts name the audience")))
                .andExpect(jsonPath("$[*].status", everyItem(is("draft"))))
                .andExpect(jsonPath("$[0].sections").doesNotExist());
        mvc.perform(get("/api/exams/clf-c02/articles?domain=3"))
                .andExpect(jsonPath("$", hasSize(1)))
                .andExpect(jsonPath("$[0].id").value("clf-d3-services"));
    }

    @Test
    void servesOneArticleWithItsSectionsAndSources() throws Exception {
        mvc.perform(get("/api/articles/ccaof-d1-prompting"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.examId").value("ccao-f"))
                .andExpect(jsonPath("$.title").value("Writing prompts that give Claude what it can't know"))
                .andExpect(jsonPath("$.status").value("draft"))
                .andExpect(jsonPath("$.reviewedOn").doesNotExist())
                .andExpect(jsonPath("$.sections", hasSize(4)))
                .andExpect(jsonPath("$.sections[0].heading").value("What a strong prompt contains"))
                .andExpect(jsonPath("$.sections[0].paragraphs", hasSize(1)))
                .andExpect(jsonPath("$.sections[0].bullets", hasSize(4)))
                .andExpect(jsonPath("$.sections[3].paragraphs", hasSize(0)))
                .andExpect(jsonPath("$.sections[3].bullets[0]").value("Wrong format: the prompt never asked for one."))
                .andExpect(jsonPath("$.sources[0].label", startsWith("CCAO-F exam guide v1.1")))
                .andExpect(jsonPath("$.sources[0].url").doesNotExist());
        mvc.perform(get("/api/articles/clf-d1-cloud-concepts"))
                .andExpect(jsonPath("$.sources[0].url", startsWith("https://docs.aws.amazon.com/")));
    }

    @Test
    void anUnknownArticleOrExamIsNotFound() throws Exception {
        mvc.perform(get("/api/articles/no-such-article")).andExpect(status().isNotFound());
        mvc.perform(get("/api/exams/no-such-exam/articles")).andExpect(status().isNotFound());
        mvc.perform(get("/api/exams/no-such-exam/examples")).andExpect(status().isNotFound());
    }

    @Test
    void listsAnExamsWorkedExamplesWithTheWeakAndBetterVersions() throws Exception {
        mvc.perform(get("/api/exams/ccao-f/examples"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$", hasSize(3)))
                .andExpect(jsonPath("$[0].id").value("ccaof-ex-rewrite"))
                .andExpect(jsonPath("$[0].title").value("Rewriting a vague prompt"))
                .andExpect(jsonPath("$[0].taskId").value("1.1"))
                .andExpect(jsonPath("$[0].taskName").value("Prompt construction"))
                .andExpect(jsonPath("$[0].weak", startsWith("Write something about our new scheduling app")))
                .andExpect(jsonPath("$[0].better", startsWith("Write a 120-word email")))
                .andExpect(jsonPath("$[0].why", startsWith("The rewrite names the reader")))
                .andExpect(jsonPath("$[0].situation", startsWith("A marketing coordinator")))
                .andExpect(jsonPath("$[0].status").value("draft"));
        mvc.perform(get("/api/exams/clf-c02/examples")).andExpect(jsonPath("$", hasSize(3)));
    }

    @Test
    @Transactional
    void anArticleTakenOutOfTheContentIsNoLongerShown(@TempDir Path tmp) throws Exception {
        Path content = copyContent(tmp);
        Path f = content.resolve("articles.json");
        Files.writeString(f, Files.readString(f).replace("\"id\": \"ccaof-d1-prompting\"", "\"id\": \"ccaof-d1-renamed\""));
        new ContentLoader(jdbc, content.toString()).load();
        mvc.perform(get("/api/articles/ccaof-d1-prompting")).andExpect(status().isNotFound());
        mvc.perform(get("/api/articles/ccaof-d1-renamed")).andExpect(status().isOk());
        mvc.perform(get("/api/exams/ccao-f/articles")).andExpect(jsonPath("$", hasSize(6)));
    }

    @Test
    @Transactional
    void anArticleSourceThatIsNotHttpsStopsTheLoad(@TempDir Path tmp) throws Exception {
        Path content = copyContent(tmp);
        Path f = content.resolve("articles.json");
        Files.writeString(f, Files.readString(f).replaceFirst("https://docs.aws.amazon.com", "http://docs.aws.amazon.com"));
        assertThatThrownBy(new ContentLoader(jdbc, content.toString())::load).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("http://docs.aws.amazon.com").hasMessageContaining("https");
    }

    @Test
    @Transactional
    void anArticleForATaskNotInTheExamStopsTheLoad(@TempDir Path tmp) throws Exception {
        Path content = copyContent(tmp);
        Path f = content.resolve("articles.json");
        Files.writeString(f, Files.readString(f).replaceFirst("\"1.1\"", "\"9.9\""));
        assertThatThrownBy(new ContentLoader(jdbc, content.toString())::load).isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("9.9");
    }

    private Path copyContent(Path tmp) throws Exception {
        Path content = Path.of(contentDir).toAbsolutePath().normalize();
        try (var files = Files.walk(content)) {
            for (Path f : files.toList()) {
                Path target = tmp.resolve(content.relativize(f).toString());
                if (Files.isDirectory(f)) {
                    Files.createDirectories(target);
                } else {
                    Files.copy(f, target);
                }
            }
        }
        return tmp;
    }
}
