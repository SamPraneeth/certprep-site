# CertPath — Independent Technical Review

**Repository:** `SamPraneeth/certprep-site`  
**Review date:** 14 December 2026  
**Review type:** Static code, architecture, security, content, and release-readiness review  
**Status:** Findings must be revalidated against the current branch before implementation.

> This review reflects static inspection of repository files and data validation. The custom smoke test was not successfully executed in the review environment, so this is not a runtime certification, live Supabase test, or penetration test. Claude should independently reproduce each finding against the current code before changing anything.

## 1. Executive summary

CertPath has a sensible lightweight architecture for a free certification-preparation site: a static HTML/CSS/JavaScript frontend, JSON content banks, local-first progress, optional Supabase authentication/sync, and row-level security. The code is separated into reasonably clear modules, and several good security and accessibility choices are already present.

**Recommendation: do not treat the current version as ready for a broad public launch until the P1 issues below are resolved and tested.**

Highest-priority risks:
1. Local progress is not isolated by authenticated user, creating a potential cross-account data leak and accidental upload of one user's data into another user's account.
2. A user may be unable to reliably uncheck a study task after cloud sync.
3. Historical exam review relies on the current question bank rather than an immutable snapshot of the questions used in the attempt.
4. The first Claude full mock exam is materially unbalanced against the published domain blueprint.
5. Public content mode appears to hide all knowledge-base articles and worked examples because they are still marked `draft`.

## 2. Severity definitions

- **P1 — High:** Resolve before public launch. Can affect privacy, correctness, core user data, or the advertised product experience.
- **P2 — Medium:** Resolve before or soon after launch. Can cause reliability, content-quality, or trust problems.
- **P3 — Lower priority / hardening:** Improve as part of release preparation or ongoing maintenance.

## 3. P1 findings — resolve before public launch

### P1.1 — Local progress is not isolated by authenticated account

**Areas:** `assets/js/store.js`, `assets/js/auth.js`, progress views.

The store uses a single browser local-storage key (`certpath.v1`) for attempts and study ticks, regardless of which Supabase user is signed in. Sign-out only signs out of Supabase; it does not namespace the local state. Remote attempts are merged into local state, and views read the same global attempt collection.

Risks on a shared browser:
- Account B may see Account A's locally stored attempts.
- If Account B signs in and has no remote study row, existing local study ticks may be uploaded into Account B's account during sync.

**Recommended design:**
- Keep anonymous/guest progress in a separate guest namespace.
- Store signed-in progress under a namespace derived from the authenticated Supabase user ID.
- On auth changes, load only the matching user's local namespace.
- On sign-out, stop account sync and switch to guest state or a clean signed-out state; do not leave the previous account's data active.
- Make guest-to-account migration explicit and user-approved, with a summary of what will move.
- Never automatically upload a previous account's data to a newly signed-in account.
- Consider local-data handling after account deletion and on shared/public devices.

**Acceptance criteria:**
1. Sign in as User A, complete an exam, and mark study tasks.
2. Sign out, then sign in as User B in the same browser.
3. User B must not see User A's attempts or study ticks.
4. User B's first sync must not upload User A's local records.
5. Sign out and return to guest mode; guest data must remain separate from both accounts.
6. If guest migration is offered, it must require explicit confirmation and migrate only the guest namespace.
7. Add automated tests for account switching, sign-out, first-time account sync, and guest migration.

### P1.2 — Unchecking a cloud-synced study task may not persist

**Areas:** `assets/js/store.js`, `assets/js/auth.js`.

The local `setStudy(key, false)` path deletes the key and marks study data dirty. During sync, the app fetches remote ticks and merges them into local state. The merge uses an object spread equivalent to `state.study = { ...remote, ...state.study }`. Because an intentional local deletion is represented by absence, a still-existing remote key can be merged back into local state. The task can reappear after sync.

**Recommended fix:** Use explicit deletion tracking (tombstones) or a conflict-aware sync model. A deletion must be represented as a change that can be synchronized, not merely as a missing property. Define conflict rules for local and remote updates, including timestamps or version numbers where appropriate.

**Acceptance criteria:**
1. Sign in and sync a study task to the cloud.
2. Uncheck the task while online; refresh and confirm it remains unchecked.
3. Uncheck while offline; reconnect and sync; confirm the remote copy is deleted and the task stays unchecked.
4. Test simultaneous changes from two browser sessions and document the conflict rule.
5. Add regression tests for deletion, not just addition.

### P1.3 — Historical exam results depend on the current question bank

**Areas:** `assets/js/engine.js`, `assets/js/views.js`.

Attempts store identifiers, option ordering, selected choices, score, and an `examVersion`, but do not appear to retain complete question snapshots. The results view retrieves questions from the current visible question bank and joins answers by question ID.

If a question is removed, hidden by content mode, or edited after an attempt, the historical result may lose its explanation or show updated wording/answer context. The saved `examVersion` does not appear to select an immutable historical bank version.

**Recommended fix:** Store a compact immutable snapshot of each question used in an attempt, including prompt, options, correct answer(s), explanation, domain/task, and source references. Alternatively, maintain immutable versioned question-bank files and resolve each attempt against the exact recorded version. A snapshot is generally the more robust option for a static learning app.

**Acceptance criteria:**
1. Complete an exam and save the attempt.
2. Change or remove one source question in a test fixture.
3. Open the old result; its original prompt, options, answer, and explanation must remain unchanged.
4. Verify old attempts remain readable after content-mode changes.
5. Include a migration/fallback strategy for attempts created before snapshots existed.

### P1.4 — Claude full mock exam 1 is materially unbalanced

**Areas:** `data/questions/ccao-f.json`, `data/sets.json`.

The reviewed Claude question bank contained 245 questions: 102 marked `checked` and 143 marked `reviewed`. The ten test sets contained 14 questions each. `full1` was composed from t1–t5 (70 questions); `full2` from t6–t10 (70 questions).

Measured `full1` distribution:

| Domain | Full 1 count | Full 1 share | Official blueprint share |
|---|---:|---:|---:|
| Domain 1 | 5 | 7.1% | 15% |
| Domain 2 | 21 | 30.0% | 20% |
| Domain 3 | 5 | 7.1% | 15% |
| Domain 4 | 9 | 12.9% | 18% |
| Domain 5 | 21 | 30.0% | 15% |
| Domain 6 | 9 | 12.9% | 17% |

Measured `full2` distribution:

| Domain | Full 2 count | Full 2 share | Official blueprint share |
|---|---:|---:|---:|
| Domain 1 | 10 | 14.3% | 15% |
| Domain 2 | 14 | 20.0% | 20% |
| Domain 3 | 10 | 14.3% | 15% |
| Domain 4 | 13 | 18.6% | 18% |
| Domain 5 | 11 | 15.7% | 15% |
| Domain 6 | 12 | 17.1% | 17% |

**Recommended fix:** Rebuild `full1` using the official exam blueprint and a documented rounding/allocation method. Validate both full mocks automatically whenever question sets change. Do not merely rename the set; correct the distribution.

**Acceptance criteria:**
- Mock exam domain counts match the official blueprint as closely as integer question counts allow.
- A validation script reports actual counts, actual percentages, target percentages, and deviations.
- CI fails when a full mock exceeds an agreed deviation threshold.
- The source blueprint version/date is documented.

### P1.5 — Public mode appears to hide all study articles and examples

**Areas:** `config.js`, `assets/js/data.js`, `data/kb.json`, `data/examples.json`.

The reviewed knowledge base had 10 articles and all were marked `draft`. The examples bank had 6 examples and all were marked `draft`. The visibility helper hides drafts in `public` mode. As a result, public mode appears to hide all 10 articles and all 6 worked examples.

This conflicts with the advertised knowledge-base/study-guide/worked-example experience.

**Recommended options:**
- Complete review and publish the articles/examples before launch; or
- Keep them hidden but accurately describe the launch feature set and navigation; or
- Introduce a clearly defined content status workflow, with public visibility controlled by an explicit publish status.

Also correct the comment in `config.js`: it says public mode hides anything not checked against an official source, while the reviewed `data.js` logic allows both `checked` and `reviewed` content. Code and documentation should agree.

**Acceptance criteria:**
- A content inventory test checks counts by status and content type.
- Public mode exposes exactly the content intended for publication.
- Draft content is not exposed accidentally.
- Navigation does not advertise empty or unavailable sections.
- Config comments and README wording match actual visibility rules.

## 4. P2 findings — reliability, quality, and release hardening

### P2.1 — Timer excludes time spent in a hidden browser tab

**Area:** `assets/js/engine.js`.

The `visibilitychange` handler resets the last-tick timestamp when the page becomes visible. This can exclude time spent in a hidden tab and effectively allow the timer to pause without the user selecting an explicit pause action.

**Recommended fix:** Calculate remaining time against a wall-clock deadline (`deadline = start time + allowed duration`) and derive remaining seconds from the current time. Keep any explicit pause feature separate and make its behavior clear.

**Test:** Hide the tab for a known interval and return; remaining time should reflect the elapsed interval unless the user explicitly paused under a supported pause policy.

### P2.2 — Cloud sync has weak failure feedback and possible races

**Areas:** `assets/js/auth.js`, `assets/js/store.js`, UI sync status.

Observed concerns:
- Upload failures are logged to the console but are not clearly surfaced to the user.
- Some fetch failures are silently ignored.
- The UI can imply that progress is saved to the account when the cloud operation failed.
- Multiple sync calls can overlap (for example, auth events and study changes), allowing stale snapshots to race with newer state.
- The app does not appear to subscribe to store changes in a way that guarantees a currently rendered view updates after remote sync completes.
- Attempt fetching uses `.limit(500)` without pagination, so older attempts may not be downloaded after a user exceeds that limit.

**Recommended fix:** Serialize sync operations through a queue or single-flight mechanism; track `idle`, `syncing`, `synced`, and `error` states plus last successful sync time; surface retryable errors; mark records synced only after server confirmation; refresh relevant views after remote changes merge; paginate attempts; and define conflict behavior for attempts and study ticks.

**Acceptance criteria:** Simulate offline mode, rejected requests, slow requests, duplicate auth events, and more than 500 attempts. Confirm no stale overwrite, no false “saved” state, and a visible retry path.

### P2.3 — AWS preparation content is currently a sample, not a full mock

**Areas:** `data/questions/clf-c02.json`, `data/sets.json`.

The reviewed AWS bank contained 16 questions across four domains (4, 5, 5, and 2). The sets file contained one AWS sample/warmup set with 16 questions and a 22-minute duration. No full AWS mock was present in the reviewed data. The bank also lacked multiple-response questions, and review notes identified exam-task coverage gaps.

**Recommended fix:** Keep the product label as “sample” until there is sufficient breadth and blueprint coverage. Expand the question bank by domain/task, add realistic multiple-response items where appropriate, and create full-length mock sets only after coverage and quality checks.

**Acceptance criteria:** Every current exam-guide domain and task is mapped to content; a coverage report identifies gaps and question counts per task; full mocks meet the current official exam format and blueprint; sources are retained.

### P2.4 — Human content review is outstanding

**Areas:** `data/questions/REVIEW.md`, question metadata, content tags.

The review notes indicated that source checks were performed by Claude and that the site owner had not yet spot-checked the content. The Claude bank had 102 questions marked `checked` and 143 marked `reviewed`; AWS had 16 questions marked `checked`, but metadata described Claude source checking rather than independent human verification.

The current labels distinguish AI-generated content and whether an answer is backed by an official source, but do not clearly communicate whether a human subject-matter reviewer independently verified it.

**Recommended fix:** Use distinct statuses such as `ai_drafted`, `source_checked`, `human_verified`, and `published`. Do not imply source matching is equivalent to human verification. Record reviewer, date, source URL, and review notes.

**Acceptance criteria:** A reviewer can identify the verification status of every published question/article. Public UI labels accurately explain each status.

### P2.5 — Rejected fetch promises remain cached

**Area:** `assets/js/data.js`.

The data loader caches a fetch promise. If the promise rejects, the rejected promise may remain in the cache, so later attempts reuse the same failure until a full reload.

**Recommended fix:** On rejection, remove the failed promise from the cache before rethrowing, allowing a later retry.

**Acceptance criteria:** Simulate a transient first-request failure followed by success; the second attempt should fetch again and load content.

### P2.6 — Local-storage write errors are silently ignored

**Area:** `assets/js/store.js`.

Storage write errors appear to be swallowed. If browser storage is unavailable or quota is exceeded, the UI may still imply that progress was saved.

**Recommended fix:** Return/emit a persistence result and show a clear warning when local persistence fails. Avoid claiming data is saved when the write failed.

**Acceptance criteria:** Mock `localStorage.setItem` to throw and confirm the user receives an understandable warning and the app does not falsely report successful persistence.

### P2.7 — UI may remain stale after remote sync

**Areas:** `assets/js/store.js`, `assets/js/auth.js`, view rendering.

The store exposes change listeners, but the app did not appear to subscribe in a way that guarantees a currently rendered view updates after a background remote merge.

**Recommended fix:** Subscribe the application/view layer to store changes and update affected UI safely, avoiding full rerenders that destroy active exam state.

**Acceptance criteria:** Complete a remote sync while a progress view is open; the view reflects the merged state without requiring manual navigation or reload.

### P2.8 — Attempt download limit has no pagination

**Area:** `assets/js/auth.js`.

The remote attempt query uses a limit of 500 without an evident pagination mechanism.

**Recommended fix:** Implement cursor/offset pagination, or define and document a retention policy that does not silently omit history.

**Acceptance criteria:** A test account with more than 500 attempts can sync the full expected history.

### P2.9 — Content visibility defaults fail open

**Area:** `assets/js/data.js`.

The helper effectively shows drafts whenever `contentMode` is anything other than `public`. A typo or missing configuration value can therefore expose draft content.

**Recommended fix:** Validate content mode against an explicit allowlist and use the safest intended default. Do not treat every unknown value as permission to show drafts.

**Acceptance criteria:** Unknown/missing content modes do not expose drafts; invalid configuration is reported during development/CI.

### P2.10 — AWS placeholder generator can overwrite curated data

**Area:** `tools/make-aws-placeholders.py`.

The script writes to a hardcoded machine-specific path ending in `data/questions/clf-c02.json`. In an environment where that path exists, running the script could overwrite the curated AWS question bank with placeholders.

**Recommended fix:** Make the output path a required or explicit CLI argument. Refuse to overwrite an existing file unless the user passes a deliberate `--force` option. Prefer writing to a separate generated/temporary path.

**Acceptance criteria:** Default execution cannot overwrite the curated bank; the script prints the exact output path and requires explicit opt-in to overwrite.

### P2.11 — External URLs need scheme validation

**Area:** `assets/js/views.js` and data rendering helpers.

HTML escaping prevents markup injection but does not make a URL scheme safe. A value such as `javascript:` can remain dangerous when inserted into an `href`, even if HTML-escaped. Current repository URLs appeared to be HTTPS, but the rendering boundary should enforce the rule.

**Recommended fix:** Parse and validate external URLs and allow only `https:` (and `http:` only if there is a documented requirement). Reject or render invalid URLs as plain text.

**Acceptance criteria:** Unit tests reject `javascript:`, `data:`, and other unsupported schemes, and accept valid HTTPS URLs.

### P2.12 — Public testimonial form may be vulnerable to spam

**Area:** testimonial submission flow and Supabase policies.

The database policy allows anonymous insertion of pending testimonials with consent. No visible CAPTCHA or rate-limiting mechanism was identified in the reviewed frontend/schema.

**Recommended fix:** Add appropriate abuse controls (for example, edge/server-side rate limiting and bot protection) before promoting the public form. Keep moderation and pending status.

**Acceptance criteria:** Anonymous submissions are rate-limited, moderated, and cannot read or alter other testimonials.

## 5. P2 security and deployment hardening

### 5.1 — Client-submitted scores are not authoritative

The browser calculates scores and an authenticated user can potentially submit arbitrary attempt values for their own account through the API. This may be acceptable for private personal progress, but it is not safe for leaderboards, prizes, certificates, or any trusted ranking.

**Recommendation:** If scores ever become authoritative, validate exam answers and scoring server-side. Until then, treat stored scores as personal progress data.

### 5.2 — Question answers are visible to the browser

Because question banks are public client-side JSON, users can inspect correct answers through network requests or developer tools. This is expected for a free practice site, but it is not a secure exam-delivery system.

**Recommendation:** Accept this tradeoff for free practice content, but do not market it as secure/proctored testing. If secure assessment becomes a requirement, move answer evaluation to a server-side service.

### 5.3 — Supabase SDK dependency is not pinned to an exact version

The frontend loads Supabase JS from jsDelivr using a major-version path (`@supabase/supabase-js@2/+esm`).

**Recommendation:** Pin an exact tested version and update deliberately after regression testing.

### 5.4 — Security headers are incomplete and platform-dependent

The reviewed `_headers` file included `X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`, and `Permissions-Policy`, but no Content Security Policy (CSP). Cloudflare Pages supports `_headers`; GitHub Pages does not automatically apply this file as response headers.

**Recommendation:** Add a carefully tested CSP compatible with the app's scripts, styles, Supabase, and CDN usage; verify actual response headers on the deployed host; document hosting-specific header behavior; and do not assume `_headers` protects a GitHub Pages deployment.

### 5.5 — Supabase RLS baseline is a positive finding

The reviewed schema generally used own-user policies for attempts and study data. Anonymous testimonial insertion was restricted to pending/consented submissions, and no public select/update/delete policy was identified for testimonials. No service-role key was found in the frontend files reviewed.

Retain these protections and add policy tests. Never put a Supabase service-role key in browser code.

## 6. Frontend, accessibility, and maintainability

### Positive findings

- Code is separated into modules such as `data.js`, `auth.js`, `store.js`, `engine.js`, `ui.js`, and `views.js`.
- The app uses a lightweight static architecture with no mandatory build step.
- Local-first guest progress is a useful product choice, provided account isolation is corrected.
- Supabase row-level security is a good foundation.
- The UI includes responsive layouts, dark-mode support, focus-visible styling, a skip link, reduced-motion handling, and labeled form controls.
- External links commonly use `rel="noopener"`.
- The exam scoring implementation appeared broadly reasonable on static inspection, including multi-select handling.

### P3.1 — Invalid CSS font shorthand

**Area:** `assets/style.css`.

The rule `button,.btn{...font:600 16px/1.2 inherit;...}` uses an invalid font shorthand combination. Replace it with explicit declarations while retaining other existing declarations:

```css
button,
.btn {
  font-family: inherit;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.2;
}
```

### P3.2 — Add automated browser tests and CI

The repository review did not identify a `.github/workflows` CI workflow, a package manifest, or a browser automation suite. The custom `tools/smoke-test.mjs` uses a stub DOM and appears primarily to check that pages render. It does not substitute for real-browser testing of user flows, auth, sync, timer behavior, or Supabase policies.

**Recommendation:** Add a documented test command and CI workflow; add browser-level tests (for example, Playwright) for guest flow, sign-in/out, exam start/submit, timer, results, study ticks, account switching, and offline sync; retain data validation tests for IDs, schema, domains, sources, statuses, and mock blueprints; and run tests on every pull request.

## 7. Test and review limitations

- This review was based on static inspection of repository files and data validation.
- The custom Node smoke test was not successfully executed in the review environment because the environment could not resolve GitHub during the attempted clone.
- No live Supabase account-switch test, real browser interaction test, production deployment test, or penetration test was completed.
- Claude should reproduce each finding against the current branch and report any finding that is no longer applicable.
- Any implementation should include tests demonstrating the fix; a code change alone is not proof that the issue is resolved.

## 8. Recommended implementation sequence

### Phase 1 — Privacy and data correctness (P1)
1. Fix local progress isolation by authenticated user.
2. Implement safe sign-out/account-switch behavior and explicit guest migration.
3. Fix synced study-task deletion using tombstones or equivalent conflict-aware semantics.
4. Preserve immutable historical exam question snapshots.
5. Rebalance Claude full mock exam 1 against the official blueprint.
6. Resolve public-mode visibility for knowledge-base articles and examples.

### Phase 2 — Reliability (P2)
1. Correct timer behavior for hidden tabs.
2. Serialize sync and expose reliable sync status/errors/retry.
3. Add pagination for attempt history.
4. Make storage failures visible.
5. Retry failed content fetches.
6. Refresh affected UI after sync merges.
7. Validate content-mode configuration and external URL schemes.
8. Make the AWS placeholder generator safe by default.

### Phase 3 — Content quality (P2)
1. Complete independent human review of published questions.
2. Publish or clearly withhold articles and worked examples.
3. Expand AWS question/task coverage.
4. Add realistic multiple-response questions and full mocks only when coverage is sufficient.
5. Add automated content/blueprint validation.

### Phase 4 — Release hardening (P2/P3)
1. Pin the Supabase SDK version.
2. Add CSP and verify hosting-specific security headers.
3. Add testimonial abuse protection.
4. Add browser automation and GitHub Actions CI.
5. Run a full staging deployment checklist.
6. Document known limitations, especially client-visible answers and non-authoritative client-side scores.

## 9. Instructions for the implementation agent (Claude)

Please treat this document as an independent review backlog, not as permission to make every change at once.

1. **Re-check the current repository state first.** Some findings may have been fixed since this review.
2. For each finding, identify the exact files/functions and show evidence before proposing a change.
3. Do not make unrelated refactors or redesign the application while fixing a finding.
4. Prioritize P1 issues. Work in small, reviewable changes.
5. Before implementing account-data changes, explain the proposed data model, guest migration behavior, sign-out behavior, and backward-compatibility plan.
6. Add regression tests for each bug. Include the test command and actual results.
7. Do not claim a test passed unless it was actually executed.
8. Preserve existing user data. Do not silently delete, merge, or upload data across accounts.
9. Do not put secrets, service-role keys, or private credentials in frontend files or commits.
10. Summarize each change with: finding ID, root cause, files changed, behavior changed, tests run, test results, remaining risks, and migration steps.
11. Keep changes in a dedicated branch and open a pull request for owner review. Do not merge to `main` without the owner's approval.
12. The repository owner makes final decisions about scope and merging.

## 10. Review status tracker

Update this section as findings are independently reproduced and fixed. Do not mark an item complete based only on a code edit; require acceptance criteria and regression tests.

| ID | Priority | Finding | Status |
|---|---|---|---|
| P1.1 | P1 | Account data isolation | Open — reproduce and fix |
| P1.2 | P1 | Synced study-task deletion | Open — reproduce and fix |
| P1.3 | P1 | Historical exam snapshots | Open — reproduce and fix |
| P1.4 | P1 | Claude full mock 1 blueprint balance | Open — validate and rebalance |
| P1.5 | P1 | Public mode hides all articles/examples | Open — confirm and resolve |
| P2.1 | P2 | Hidden-tab timer behavior | Open |
| P2.2 | P2 | Sync errors, races, and feedback | Open |
| P2.3 | P2 | AWS content depth and mock coverage | Open |
| P2.4 | P2 | Independent human content review | Open |
| P2.5 | P2 | Rejected fetch promise cache | Open |
| P2.6 | P2 | Silent local-storage errors | Open |
| P2.7 | P2 | UI refresh after remote sync | Open |
| P2.8 | P2 | Attempt pagination | Open |
| P2.9 | P2 | Fail-open content mode | Open |
| P2.10 | P2 | AWS placeholder generator overwrite risk | Open |
| P2.11 | P2 | External URL scheme validation | Open |
| P2.12 | P2 | Testimonial abuse protection | Open |
| P3.1 | P3 | Invalid CSS font shorthand | Open |
| P3.2 | P3 | Browser tests and CI | Open |

---

**End of review.**