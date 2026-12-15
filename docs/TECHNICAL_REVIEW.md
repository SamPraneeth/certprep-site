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

---

# Review update — 14 December 2026

**Reviewed branch:** `main`  
**Latest reviewed commit:** [`37cd90a`](https://github.com/SamPraneeth/certprep-site/commit/37cd90a1f9e35bfbb204c35d61b890bb3287f495)  
**Comparison base:** `32845f02086a5ddb37b4763846d39ff960401815` (the merge base with the review branch)  
**Review branch:** `chatgpt/technical-review`

## A. What changed

There were **12 commits ahead of the review branch's merge base on `main`** at the time of this review. The repository's pull-request listing returned no pull requests, so these appear as direct commits to `main`, not changes merged through a PR. The change set is substantial: the earlier static app was moved under `static-site/` and retained as a reference; the active application is now a new full-stack implementation:

- Spring Boot 4 / Java 21 API under `api/`.
- Angular 22 frontend under `web/`.
- MySQL schema and Flyway migrations under `api/src/main/resources/db/migration/`.
- Normalized JSON content under `content/`.
- GitHub Actions workflow under `.github/workflows/test.yml`.

This is an architectural replacement, not a small patch to the original static app. The old static-site findings must not automatically be treated as defects in the new Angular/Spring application. The root README explicitly says the static app is retained for reference and is not used by the full-stack app.

## B. CI and test evidence

**Executed by GitHub Actions, not by this review session:** the latest workflow run associated with the reviewed HEAD (`37cd90a`) completed successfully on 14 December 2026. Both jobs passed:

- API: `./mvnw -B -ntp test` — success.
- Web: `npm ci` and `npm test` — success.

The run was [GitHub Actions run 49377957265](https://github.com/SamPraneeth/certprep-site/actions/runs/49377957265). Two additional runs for the same HEAD also reported success. I inspected the job summaries; I did not execute Maven, npm, or a live MySQL/browser test in this review environment.

**CI gaps:** the workflow does not run `npm run build`, the optional `npm run test:live`, the legacy static-site smoke test, a real MySQL service test, or a security/dependency scan. The migration test uses H2 in MySQL mode. The README is commendably explicit that the migration was manually checked once on MySQL 8.0.46/Linux, not on MySQL 8.4 or macOS.

## C. Status of the previous findings against the new active application

| Previous ID | New status | Re-review |
|---|---|---|
| P1.1 Account data isolation | **Deferred / public-launch blocker** | The active app no longer uses Supabase sync and has no sign-in/accounts. This removes the old cross-account sync path, but attempts are not associated with a user. The API is deliberately loopback-only today. Do not expose it to a network or host multiple users until authentication and owner-scoped data access exist. The legacy static app still contains its prior Supabase implementation and should remain reference-only. |
| P1.2 Synced study-task deletion | **Not applicable to active app** | The new full-stack version does not include study-guide ticks or cloud sync. The old static reference code retains the old sync implementation. |
| P1.3 Historical exam snapshots | **Fixed for new attempts; migration fallback remains** | V3 adds a snapshot column and `AttemptService` writes prompt/choice/answer/explanation/label/source data with each attempt. `AttemptSnapshotTest` verifies old results survive edits. Attempts created before V3 intentionally fall back to current question content; README discloses this. |
| P1.4 Full mock 1 balance | **Fixed** | Full mock 1 now names 70 questions with counts D1 11, D2 14, D3 10, D4 13, D5 10, D6 12. `FullMockBalanceTest` checks every full mock against largest-remainder targets with a one-question tolerance. |
| P1.5 Public-mode articles/examples | **Not applicable to active app; feature deferred** | The new app explicitly omits study-guide pages. The legacy static site still contains the old knowledge-base/examples content and its prior visibility behavior. |
| P2.1 Hidden-tab timer | **Fixed in active app** | `web/src/app/core/exam-run.ts` uses a wall-clock deadline and tests that closing/reopening the page consumes elapsed time. The old static reference engine still has the old visibility handler behavior. |
| P2.2 Cloud sync races/errors | **Not applicable to active app** | No cloud sync exists in the current full-stack app. Attempts are saved to local MySQL through the API. |
| P2.3 AWS content depth | **Open** | AWS still has 16 questions and one 16-question sample set. The README accurately calls it a sample, not a full mock. |
| P2.4 Independent human content review | **Open** | Labels distinguish AI-generated/source-backed from AI-generated/not-yet-source-backed, but do not establish independent human subject-matter verification. |
| P2.5 Rejected fetch promise cache | **Not applicable to active API; legacy-only** | The new API loads JSON at startup and fails startup on invalid content. The old static data loader remains in `static-site/`. |
| P2.6 Silent local-storage errors | **Still open in active app** | `web/src/app/core/exam-run.ts:57-62` swallows storage write errors. The UI continues even though a refresh may lose the in-progress exam. |
| P2.7 UI refresh after remote sync | **Not applicable to active app** | No remote sync in the current architecture. |
| P2.8 500-attempt sync pagination | **Not applicable as previously framed** | No remote sync exists. The current API deliberately returns only the most recent 20 attempts in its history endpoint; that is a product limit, not sync pagination. |
| P2.9 Fail-open content mode | **Fixed in active app** | The new loader only maps explicit `checked` and `reviewed` statuses to visible labels; unknown/draft statuses are skipped. |
| P2.10 Placeholder generator overwrite | **Fixed** | `tools/make-aws-placeholders.py` was removed. |
| P2.11 External URL scheme validation | **Fixed at content ingestion** | `ContentLoader.https` requires HTTPS with a host; tests cover HTTP and a javascript-scheme URL in content sources. |
| P2.12 Testimonial abuse | **Not applicable to active app** | The full-stack app has no testimonial endpoint/form. The legacy static reference still contains its prior testimonial/Supabase implementation. |
| P3.1 CSS font shorthand | **Legacy-only / not rechecked as active UI defect** | The old stylesheet is under `static-site/`. The Angular app has its own `web/src/styles.css`; the active app should be checked there if the old stylesheet is ever reused. |
| P3.2 Browser tests and CI | **Partially fixed** | CI now runs API and Angular unit tests. There is a live integration test command, but CI does not run it, does not build Angular, and does not test against real MySQL. |

## D. New findings from the full-stack implementation

### P1.6 — No authentication or attempt ownership: public hosting is unsafe

**Evidence:**
- `api/src/main/resources/application.properties:3-4` binds the API to `127.0.0.1` and comments that there is no sign-in.
- `api/src/main/java/org/certprep/api/attempt/AttemptController.java:33-40` exposes attempt lookup by numeric ID and a recent-attempt list without an authenticated principal or owner filter.
- `api/src/main/resources/db/migration/V1__baseline.sql` defines attempts without a user/owner column.
- Root `README.md:110-112` says sign-in/accounts are not part of this version and attempts are saved without a user.

**Assessment:** The loopback bind is a good containment measure for the documented single-computer development setup. It is not a substitute for authentication. If someone changes the bind address for cloud hosting, puts a reverse proxy in front of the API, or exposes the API on a LAN, any caller who can reach it may enumerate attempt IDs, read other people's results, and create attempts in the same database. Even on one shared computer, different people using the same local API/browser profile do not have separate attempt ownership.

**Required before any shared/public deployment:**
- Add authentication and server-derived owner identity.
- Add an owner/user foreign key to attempts and enforce owner scoping for create, list, and read.
- Do not accept a user ID from the request body as proof of ownership.
- Add authorization tests proving User B cannot read User A's attempt by ID or list it.
- Keep loopback binding until the authorization work is complete.

**Reproduction once the API is running locally:** create an attempt, then call `GET /api/attempts/{id}` without any credentials; it returns the result. Call `GET /api/attempts` to see the recent attempts. This is expected in the current local-only version but is a deployment blocker.

### P1.7 — Mock exam integrity is explicitly client-controlled

**Evidence:**
- `README.md:17` states the practice answer endpoint `POST /api/questions/{id}/check` returns the answer key and can be called during a mock.
- `README.md:22` states the deadline is held only in browser local storage and the server does not record exam start or validate elapsed time.
- `api/src/main/java/org/certprep/api/attempt/AttemptRequest.java` accepts client-provided `seconds` and `timeUp`.
- `api/src/main/java/org/certprep/api/attempt/AttemptService.java:143-144` persists those values as supplied by the client.

**Assessment:** The backend correctly calculates correctness from the question bank rather than trusting a client-supplied score. However, this is not a secure or proctored exam simulation. A caller can obtain any answer through the check endpoint, submit an arbitrary duration, and choose the `timeUp` flag. The README discloses these limitations accurately, so this is not a newly hidden bug; it is a product/security boundary.

**Required before presenting scores as authoritative:** create server-side exam sessions with a server-recorded start/deadline, bind the selected set and permitted question IDs to the session, reject submissions after expiry according to a documented policy, and disable the practice answer-check route for questions in an active mock session (or otherwise prevent it from revealing keys during that session). Add tests that attempt early key retrieval and tampered duration/timeUp submissions.

### P2.13 — In-progress exam persistence failures are silently swallowed

**Evidence:** `web/src/app/core/exam-run.ts:57-62`.

`saveRun` catches storage exceptions and intentionally does nothing. This means a user can answer many questions believing the app will survive a refresh, while a storage quota/private-mode/security error means the answers are only in memory and will disappear on reload.

**Fix:** Return a success/failure result from `saveRun`, track persistence availability in the TakeExam component, and show a persistent warning if the run cannot be stored. Do not promise refresh recovery when storage failed.

**Test:** Use a storage implementation whose `setItem` throws; verify that the component exposes a visible warning and that the user is told not to refresh/close the page.

### P2.14 — A saved run for a removed set can become stuck with no recovery action

**Evidence:**
- `web/src/app/core/exam-run.ts:35-51` restores a saved run from local storage without checking with the API that its exam/set is still offered.
- `web/src/app/pages/take-exam/take-exam.ts` loads the saved run before requesting current set questions.
- `api/src/main/java/org/certprep/api/attempt/AttemptService.java` rejects an exam submission when `exams.set(exam.id(), req.setId())` no longer resolves, using a not-found error.
- The Angular submit error handler has a dedicated path for `stale-questions` and retired exams, but a removed set on an otherwise active exam returns 404 and falls through to the generic retry message.

**Impact:** If the content owner removes or renames a set while a user has an unfinished saved run, the old run is resumed. Submission then fails with a generic message; the retry path keeps the answers and restarts the timer, but does not expose a discard/start-over action. The user can be stuck retrying an impossible submission.

**Fix:** Return a stable error code such as `set-retired`/ `set-removed`, detect it in the frontend, preserve the user's answers until they choose what to do, and provide a clear discard/start-over action. Alternatively revalidate saved run metadata against the API on resume and present a recovery screen.

**Test:** Save a run, deactivate/remove its set in the database/content, reload the Angular route, and verify the user receives a clear recovery action rather than an endless generic retry state.

### P2.15 — CI does not build the Angular production bundle or test the real database

**Evidence:** `.github/workflows/test.yml:13-38` runs `./mvnw test` and `npm test`, but not `npm run build` or the live API integration test. The README says the migration test uses H2 in MySQL mode and only one manual MySQL 8.0.46/Linux upgrade check was performed.

**Fix:**
- Add `npm run build` to CI.
- Add a MySQL 8.4 service/container job for migration and integration coverage.
- Run `npm run test:live` against a disposable test database, or consolidate its essential assertions into repeatable integration tests.
- Add the legacy smoke test only if the static reference site remains a supported artifact; otherwise document that it is not maintained/deployable.
- Consider dependency scanning and automated dependency update PRs.

### P2.16 — Removed/retired set behavior needs a stable API error contract

This is the API side of P2.14. `AttemptService.save` currently throws `NotFound` when a set ID no longer exists. The frontend distinguishes stale questions and retired exams by stable codes, but a removed set does not have a specific code. Use a conflict/stale-content response code and assert it in API tests so the client can recover deterministically.

## E. Positive changes verified by inspection

- **Architecture clarity:** the root README clearly identifies the active Angular/Spring/MySQL app and labels `static-site/` as reference-only.
- **Server-side scoring:** the API looks up allowed questions and correct choices, validates submitted question/choice IDs, and calculates scores server-side in `AttemptService`/`Scorer`. The browser does not submit a score.
- **Historical snapshots:** V3 migration and snapshot tests address the previous historical-result defect for new attempts.
- **Question-set integrity:** the content loader rejects duplicate or unknown explicitly named questions and verifies that named questions are actually visible.
- **Fail-closed content visibility:** only explicit `checked` and `reviewed` statuses are loaded into the active database; other statuses are skipped.
- **HTTPS content links:** content ingestion validates URL scheme and host; tests include a javascript-scheme rejection case.
- **Exam retirement/removal:** exam detail, question lists, practice, and new attempt submission now refuse retired/removed exams; earlier results remain readable.
- **Mock blueprint:** full-mock balance is now computed and asserted in tests rather than left to manual inspection.
- **CI exists:** both API and Angular unit-test jobs pass on the reviewed HEAD.

## F. Overall assessment as of this review

The full-stack rewrite addresses several important weaknesses in the old static app: server-side scoring, immutable snapshots for new attempts, safer content loading, exam retirement behavior, a deadline-based client timer, and automated CI/data validation.

**It is still a local single-user development application, not a public multi-user product.** The root README says this plainly, and the loopback bind is consistent with that scope. Do not deploy the API to a shared host until P1.6 (authentication and attempt ownership) is resolved. Do not market mock scores as secure/authoritative until P1.7 is resolved. The AWS bank remains a sample, and independent human content review remains outstanding.

No application code was changed during this review. Only this review document is being updated on the dedicated review branch.


---

# Review addendum — 15 December 2026

**Reviewed branch:** `main`  
**Main HEAD reviewed:** `37cd90a1f9e35bfbb204c35d61b890bb3287f495`  
**Review branch base before this update:** `435c6fceb93e779b2ab778fbfcd20a7c5364c0e5`  
**Scope:** Full-stack conversion and subsequent follow-up commits on main (12 commits; 95+ changed paths including renames). No pull requests were returned by the repository's all-state PR listing; changes were pushed directly to main.  
**Method:** GitHub commit history and branch comparison, static inspection of representative application, migration, content, CI and test files. No local build or test execution was performed in this run.

## A. Architecture change — important context

The application at repository root has been replaced by a full-stack implementation:
- Angular 22 frontend in `web/`
- Spring Boot 4 / Java 21 API in `api/`
- MySQL schema and Flyway migrations
- JSON content in `content/`
- Earlier static app moved to `static-site/` for reference

The static-site findings below should be understood as applying to the retained legacy application unless explicitly stated otherwise. The current root application is a single-user local app; the API binds to `127.0.0.1` and README says accounts/hosting are not included.

## B. Prior review findings — revalidated against the new architecture

| Prior finding | Current assessment | Evidence / notes |
|---|---|---|
| P1.1 local account isolation | **Deferred / not applicable to current single-user mode** | New app has no sign-in or account sync. Do not deploy as multi-user. Old Supabase implementation remains under `static-site/`. |
| P1.2 synced study-task deletion | **Deferred / legacy only** | New app does not implement study-task cloud sync. |
| P1.3 historical result snapshots | **Fixed for attempts saved after V3; legacy attempts remain fallback** | `V3__attempt_answer_snapshots.sql`, `AttemptService.java` snapshot record/serialization, `Results` displays saved answer data. Pre-V3 rows have NULL snapshot and still resolve from current content (documented). |
| P1.4 Claude full mock 1 balance | **Fixed with automated guard** | `content/sets.json` explicitly names 70 questions; `FullMockBalanceTest.java` validates domain deviation. Current listed target allocation: D1 11, D2 14, D3 10, D4 13, D5 10, D6 12. |
| P1.5 public knowledge base/examples hidden | **Superseded / not in new root app** | Knowledge base and examples are not part of the new full-stack feature set; static version retained. README should continue to avoid advertising these as current root-app features. |
| P2.1 hidden-tab timer | **Partially fixed, with known limitation** | `web/src/app/core/exam-run.ts` stores a deadline and derives remaining time on reload. However the deadline is localStorage-only and the server does not validate it; clearing browser storage or moving browsers resets the clock. |
| P2.2 sync races/failure feedback | **Deferred / no cloud sync in new app** | No account sync exists. |
| P2.3 AWS content depth | **Still open** | `content/sets.json` has one 16-question AWS sample set, not a full-length mock. |
| P2.4 independent human content review | **Still open** | Labels communicate AI/source status; the reviewed change set does not establish independent human subject-matter verification. |
| P2.5 rejected fetch promise cache | **Legacy-only / superseded** | New frontend loads API data over HttpClient; old static loader is in `static-site/`. |
| P2.6 silent local-storage errors | **Still present in new app** | `web/src/app/core/exam-run.ts`, `saveRun()` catches storage exceptions and intentionally ignores them. |
| P2.7 stale UI after remote sync | **Not applicable** | No remote sync in new app. |
| P2.8 attempt pagination | **Changed; review required if history grows** | API returns `recent(examId, 20)`; current app exposes only a recent-attempt view, not full pagination. |
| P2.9 fail-open content mode | **Superseded in new loader** | New server-side content loader explicitly maps allowed question statuses. |
| P2.10 unsafe AWS placeholder generator | **Fixed by removal** | `tools/make-aws-placeholders.py` deleted; retained static tool folder no longer contains that script. |
| P2.11 unsafe external URL schemes | **Fixed in server content loader** | `ContentLoader.java` validates eligibility/source URLs as HTTPS; commit f241875 added checks for eligibility and not-eligible links. Confirm all question/source URL paths remain covered. |
| P2.12 testimonial abuse | **Not applicable to new app** | No testimonial form in current root app. |
| P3.1 invalid CSS font shorthand | **Fixed in legacy static stylesheet** | Commit 9854dfb changes the invalid shorthand to longhand. |
| P3.2 CI/browser testing | **Partially fixed** | Workflow runs Maven tests and Angular unit tests. It does not run Angular production build, MySQL integration tests, or the opt-in live test. |

## C. New findings from the full-stack review

### N1 — P1 if the API is ever exposed beyond localhost: no authentication or per-user ownership

**Severity:** P1 for any network-accessible deployment; accepted limitation for current local-only mode.  
**Evidence:** `api/src/main/resources/application.properties` lines 1–4; `AttemptController.java` lines 20–40; `AttemptService.java` save/find/recent methods; `api/src/main/java/org/certprep/api/web/WebConfig.java`.

The API binds to `127.0.0.1`, and README says sign-in/accounts are not included. This is a meaningful containment measure. However, the attempt endpoints expose saved attempt data by numeric ID and recent attempts globally, with no user identity or ownership predicate. If the bind address is changed, the app is placed behind a public reverse proxy, or deployment guidance is added without authentication, users could read or create attempts belonging to others.

**Required before public/multi-user deployment:**
- Implement authentication and derive owner identity from a verified server-side principal.
- Add owner/user foreign keys to attempts and enforce ownership in every read/write query.
- Never accept an owner ID from request JSON as authorization.
- Add tests proving one user cannot read, list, update, or infer another user's attempts.
- Keep the loopback bind as a default until those controls exist.

**Reproduction for an exposed deployment:** With two saved attempts, request `GET /api/attempts` and `GET /api/attempts/{id}` without credentials; current controller has no authentication/ownership layer. This is not remotely exploitable while the API remains bound to loopback and is not proxied.

### N2 — P2: exam-run persistence failures are silently swallowed

**Severity:** P2.  
**Evidence:** `web/src/app/core/exam-run.ts`, `saveRun()` catch block (around lines 35–40).

When localStorage is full or blocked, `saveRun` catches and ignores the exception. The UI continues the exam but cannot survive refresh; a user may lose answers without any warning. This is the same class of issue as prior P2.6 and remains in the new app.

**Fix:** Return a persistence result or expose a storage-health signal. Display a visible warning that refresh/closing the tab may lose the current run. Do not claim autosave when persistence failed.

**Acceptance tests:** Mock `setItem` to throw; verify warning is visible, exam remains usable, and the user is not told progress is safely saved.

### N3 — P1 for secure/authoritative exam use: browser owns the deadline and submission duration

**Severity:** P1 if results are used for certification, rankings, or trusted assessment; P2 for casual practice.  
**Evidence:** `web/src/app/core/exam-run.ts` deadline and `toAttemptRequest()`; `api/src/main/java/org/certprep/api/attempt/AttemptRequest.java`; `AttemptService.java` stores client-provided `seconds` and `timeUp` without a server-created session/deadline.

The frontend correctly uses a fixed wall-clock deadline across reloads. However, the deadline lives only in localStorage. The API accepts client-provided elapsed seconds and timeUp flag and has no record of when the mock began. Clearing localStorage, editing it, or submitting a handcrafted request can reset/alter timing. README now explicitly documents this limitation, which is good disclosure.

**Fix before authoritative exam use:** Create a server-side exam session at start, persist start/deadline and allowed question set, bind it to an authenticated user, and calculate elapsed/time-up status on the server. Keep practice checking separate from mock-session answer disclosure.

### N4 — P2: practice answer-check endpoint can reveal keys during a mock

**Severity:** P2 for casual practice, P1 if mock scores are treated as secure.  
**Evidence:** `api/src/main/java/org/certprep/api/question/QuestionController.java`, `POST /api/questions/{questionId}/check`.

The endpoint returns `correctChoiceIds` and explanations for any active question ID. The same endpoint can be called while a mock exam is in progress. README explicitly documents this and says mock scores are honour-system until there is sign-in and a server-side exam session. This is therefore a known product limitation, not a hidden vulnerability.

**Fix for secure mock mode:** Require a practice context for `/check`; use server-side exam sessions and do not reveal correct answers until submission.

### N5 — P2: CI does not run production build or real MySQL validation

**Severity:** P2.  
**Evidence:** `.github/workflows/test.yml`; `web/package.json`; `api/src/test/resources/application-test.properties`.

CI runs `./mvnw test` using H2 in MySQL compatibility mode and `npm test`. The package has a production `build` script but CI does not call it. A separate `test:live` script exists but is opt-in and expects a running API/MySQL; it is not run in CI. H2 is useful but cannot guarantee MySQL-specific migration, collation, SQL, and Flyway behavior.

**Fix:** Add Angular production build to CI. Add a MySQL 8.4 service/container job for Flyway migration and core integration tests. Keep the live test opt-in locally if needed, but add deterministic integration coverage in CI.

### N6 — P2: attempt history is capped at 20 without pagination

**Severity:** P2 if users expect long-term history.  
**Evidence:** `AttemptController.java` `recent(..., 20)`; `AttemptService.java` recent query; `web/src/app/api/api.ts` attempts(examId).

The API only returns the most recent 20 attempts. This may be intentional for a compact history widget, but there is no cursor/offset API or UI indication that older attempts are omitted.

**Fix:** Add page/limit or cursor pagination and an explicit UI affordance for older attempts, or document a 20-attempt retention/display limit.

### N7 — P2: legacy static application remains in the repository and can be mistaken for the active product

**Severity:** P2 operational/documentation risk.  
**Evidence:** root `README.md`, `static-site/README.md`, `static-site/` tree.

The full-stack app is at repository root; the old static app is retained under `static-site/`. Root README identifies it as reference-only, which is helpful, but deployment instructions must consistently deploy the Angular build and API, not accidentally publish the old static app. The legacy app still contains its own Supabase and static content behavior, so maintainers may accidentally patch the wrong implementation.

**Fix:** Add explicit active-app labels to static-site docs and consider an archive branch or separate repository once the new app stabilizes. Ensure deployment instructions point only to root app.

## D. Positive changes verified in source

- Flyway migrations replace ad-hoc schema initialization; V1 baseline, V2 explicit set question membership, V3 immutable answer snapshots.
- Migration baseline handling was added for existing first-build databases and a migration test was added.
- Content loader validates HTTPS for key external URLs, validates explicit set question IDs, and deactivates removed content instead of deleting rows.
- Full mock 1 now explicitly names 70 questions and has a balance test.
- Retired/removed exams reject new question retrieval and submissions while prior results remain readable; the frontend offers a discard action for a retired open run.
- Stale-question submission errors are distinguished from other 4xx errors so the frontend preserves answers for recoverable errors.
- CI is now present and executes Maven and Angular unit-test commands.
- The API's loopback-only binding is an appropriate default for a single-user local application.

## E. Test and execution evidence

**Not executed by this reviewer in this run:** local Maven tests, npm tests, Angular production build, real MySQL migration, browser automation, live application, or deployment verification.

**Observed from GitHub Actions metadata:** commit `37cd90a1f9e35bfbb204c35d61b890bb3287f495` has workflow run `49377957265` named “Tests”, status `completed`, conclusion `success`. The workflow definition shows that this covers Maven tests on H2 and Angular `npm test`; it does not cover the production build or real MySQL.

The README reports a manual MySQL 8.0.46 check for baseline migration, but that is project documentation, not an independently reproduced test. It explicitly says MySQL 8.4 and macOS have not been tested.

## F. Prioritized next steps

1. Keep the API loopback-only. Do not expose it publicly until authentication, user ownership, and server-side exam sessions are implemented.
2. Fix localStorage write-failure feedback so users know when an exam run is not persisted.
3. Add production Angular build and MySQL-backed integration/migration tests to CI.
4. Decide whether attempt history is intentionally limited to 20; otherwise implement pagination.
5. Keep AWS content labelled as a 16-question sample until a full, blueprint-mapped bank exists.
6. Complete independent human subject-matter review of published questions.
7. Clearly mark `static-site/` as archived/reference-only to prevent accidental deployment or edits to the wrong app.

## G. Status tracker — new architecture

| ID | Priority | Finding | Status |
|---|---|---|---|
| N1 | P1 if network-exposed | No auth/user ownership | Deferred; acceptable only while loopback-only |
| N2 | P2 | Silent localStorage persistence failure | Open |
| N3 | P1 for authoritative exams | Client-owned deadline/elapsed time | Known limitation; server session required |
| N4 | P2/P1 secure exam | Practice answer-check exposes keys during mock | Known limitation; README discloses |
| N5 | P2 | CI omits production build and MySQL job | Open |
| N6 | P2 | Attempt history capped at 20, no pagination | Open / product decision |
| N7 | P2 | Legacy static app could be confused with active app | Mitigated by README; improve archive labeling |

**Review conclusion:** The new architecture is a meaningful improvement for a local single-user practice application. It should remain loopback-only. It is not a production multi-user or secure assessment platform yet. The strongest remaining practical issues are silent localStorage failure, missing production-build/MySQL CI coverage, and the intentionally client-controlled exam timer/answer-check limitations.

