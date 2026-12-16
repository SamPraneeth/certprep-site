package org.certprep.api.attempt;

import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.certprep.api.auth.CurrentUser;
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
    private final CurrentUser user;

    AttemptController(AttemptService attempts, CurrentUser user) {
        this.attempts = attempts;
        this.user = user;
    }

    /** Saved for the signed-in account. Signed out, the security filter chain answers 401 before this runs. */
    @PostMapping
    ResponseEntity<AttemptView> create(@Valid @RequestBody AttemptRequest request) {
        long id = attempts.save(request, user.id());
        return ResponseEntity.created(URI.create("/api/attempts/" + id)).body(attempts.find(id, user.id()).orElseThrow());
    }

    /** 404 for an attempt that belongs to someone else, so ids can't be probed. */
    @GetMapping("/{id}")
    AttemptView get(@PathVariable long id) {
        return attempts.find(id, user.id()).orElseThrow(() -> new NotFound("No attempt " + id));
    }

    /** The signed-in account's last 20. */
    @GetMapping
    List<AttemptView> recent(@RequestParam(required = false) String examId) {
        return attempts.recent(examId, 20, user.id());
    }
}
