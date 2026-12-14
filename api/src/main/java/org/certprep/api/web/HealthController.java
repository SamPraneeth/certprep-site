package org.certprep.api.web;

import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
class HealthController {

    private final JdbcTemplate jdbc;

    HealthController(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @GetMapping("/api/health")
    Map<String, Object> health() {
        Integer count = jdbc.queryForObject("SELECT COUNT(*) FROM questions WHERE active", Integer.class);
        return Map.of("status", "ok", "activeQuestions", count);
    }
}
