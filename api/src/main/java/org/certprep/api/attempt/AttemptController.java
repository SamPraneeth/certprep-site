package org.certprep.api.attempt;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import java.net.URI;
import java.util.List;
import org.certprep.api.auth.Owner;
import org.certprep.api.auth.OwnerResolver;
import org.certprep.api.web.ApiErrors.NotFound;
import org.certprep.api.web.ApiErrors.SignedOut;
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
    private final OwnerResolver owners;

    AttemptController(AttemptService attempts, OwnerResolver owners) {
        this.attempts = attempts;
        this.owners = owners;
    }

    /** Saved for the signed-in account, or for this guest browser (which gets a guest cookie if it has none). */
    @PostMapping
    ResponseEntity<AttemptView> create(@Valid @RequestBody AttemptRequest request, HttpServletRequest req,
            HttpServletResponse res) {
        if (request.isForAccount() && !owners.current(req).signedIn()) {
            throw new SignedOut("You were signed out, so this wasn't saved to your account. Sign in again and submit,"
                    + " or submit again to save it in this browser.");
        }
        Owner owner = owners.forSaving(req, res);
        long id = attempts.save(request, owner);
        return ResponseEntity.created(URI.create("/api/attempts/" + id)).body(attempts.find(id, owner).orElseThrow());
    }

    /** 404 for an attempt that belongs to someone else, so ids can't be probed. */
    @GetMapping("/{id}")
    AttemptView get(@PathVariable long id, HttpServletRequest req) {
        return attempts.find(id, owners.current(req)).orElseThrow(() -> new NotFound("No attempt " + id));
    }

    /** The caller's own last 20: the account's when signed in, otherwise this guest browser's. */
    @GetMapping
    List<AttemptView> recent(@RequestParam(required = false) String examId, HttpServletRequest req) {
        return attempts.recent(examId, 20, owners.current(req));
    }
}
