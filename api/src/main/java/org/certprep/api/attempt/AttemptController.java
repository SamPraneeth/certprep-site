package org.certprep.api.attempt;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.certprep.api.web.ApiErrors.NotFound;
import org.certprep.api.web.Views.AttemptView;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/attempts")
class AttemptController {

    private final AttemptService attempts;

    AttemptController(AttemptService attempts) {
        this.attempts = attempts;
    }

    @PostMapping
    ResponseEntity<AttemptView> create(@Valid @RequestBody AttemptRequest request) {
        long id = attempts.save(request);
        return ResponseEntity.created(URI.create("/api/attempts/" + id)).body(attempts.find(id).orElseThrow());
    }

    @GetMapping("/{id}")
    AttemptView get(@PathVariable long id) {
        return attempts.find(id).orElseThrow(() -> new NotFound("No attempt " + id));
    }

    @GetMapping
    List<AttemptView> recent(@RequestParam(required = false) String examId) {
        return attempts.recent(examId, 20);
    }
}
