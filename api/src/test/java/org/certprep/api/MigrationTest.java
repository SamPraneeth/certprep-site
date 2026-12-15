package org.certprep.api;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import org.springframework.test.context.ActiveProfiles;

/** The database is built by Flyway migrations, not by a schema.sql run at start-up. */
@SpringBootTest
@ActiveProfiles("test")
class MigrationTest {

    @Autowired
    JdbcTemplate jdbc;

    @Test
    void flywayAppliedEveryMigrationInOrder() {
        List<String> versions = jdbc.queryForList(
                "SELECT \"version\" FROM \"flyway_schema_history\" WHERE \"success\" AND \"version\" IS NOT NULL ORDER BY \"installed_rank\"",
                String.class);
        assertThat(versions).containsExactly("1", "2", "3", "6");
    }

    @Value("${spring.flyway.baseline-on-migrate}")
    boolean baselineOnMigrate;

    @Value("${spring.flyway.baseline-version}")
    String baselineVersion;

    /** A database made by the first full-stack build has the V1 tables but no Flyway history. */
    @Test
    void aDatabaseFromTheFirstBuildIsUpgradedInPlace() {
        DriverManagerDataSource old = new DriverManagerDataSource(
                "jdbc:h2:mem:firstbuild;MODE=MySQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1",
                "sa", "");
        new ResourceDatabasePopulator(new ClassPathResource("db/migration/V1__baseline.sql")).execute(old);
        JdbcTemplate j = new JdbcTemplate(old);
        j.update("INSERT INTO exams (id, vendor, name, short_name, code, version, minutes, sort_order, active) "
                + "VALUES ('x', 'v', 'n', 's', 'c', '1', 60, 0, TRUE)");

        Flyway.configure().dataSource(old).baselineOnMigrate(baselineOnMigrate).baselineVersion(baselineVersion)
                .load().migrate();

        assertThat(j.queryForList("SELECT \"version\" FROM \"flyway_schema_history\" WHERE \"success\" "
                + "AND \"version\" IS NOT NULL ORDER BY \"installed_rank\"", String.class)).containsExactly("1", "2", "3", "6");
        assertThat(j.queryForObject("SELECT \"type\" FROM \"flyway_schema_history\" WHERE \"version\" = '1'",
                String.class)).as("V1 is recorded, not run again").isEqualTo("BASELINE");
        assertThat(j.queryForObject("SELECT COUNT(*) FROM exams", Integer.class)).isEqualTo(1);
        assertThat(j.queryForObject("SELECT COUNT(*) FROM question_set_questions", Integer.class)).isZero();
        assertThat(j.queryForObject("SELECT COUNT(*) FROM attempt_answers WHERE snapshot IS NULL", Integer.class))
                .isZero();
    }

    /** Attempts saved before sign-in existed keep working: they get no owner. */
    @Test
    void existingAttemptsKeepNoOwnerAfterV6() {
        DriverManagerDataSource old = new DriverManagerDataSource(
                "jdbc:h2:mem:beforeauth;MODE=MySQL;DATABASE_TO_LOWER=TRUE;CASE_INSENSITIVE_IDENTIFIERS=TRUE;DB_CLOSE_DELAY=-1",
                "sa", "");
        Flyway.configure().dataSource(old).target("3").load().migrate();
        JdbcTemplate j = new JdbcTemplate(old);
        j.update("INSERT INTO exams (id, vendor, name, short_name, code, version, minutes, sort_order, active) "
                + "VALUES ('x', 'v', 'n', 's', 'c', '1', 60, 0, TRUE)");
        j.update("INSERT INTO attempts (exam_id, exam_version, mode, set_id, correct, total, seconds, time_up, finished_at) "
                + "VALUES ('x', '1', 'exam', 't1', 1, 2, 30, FALSE, CURRENT_TIMESTAMP)");

        Flyway.configure().dataSource(old).load().migrate();

        assertThat(j.queryForObject("SELECT COUNT(*) FROM attempts WHERE user_id IS NULL AND guest_key IS NULL",
                Integer.class)).isEqualTo(1);
        assertThat(j.queryForObject("SELECT COUNT(*) FROM users", Integer.class)).isZero();
    }
}
