# CertPath: free certification prep site

Plain HTML, CSS and JavaScript. No build step, no paid services.
Launch exams: Claude Certified Associate, Foundations (CCAO-F, guide v1.1) and AWS Certified Cloud Practitioner (CLF-C02).

## What is where
- `index.html`, `404.html`: the page shell (404 is a copy so GitHub Pages serves deep links).
- `config.js`: site name, Supabase URL and public anon key, and `contentMode`.
- `data/catalog.json`: the exam catalog (version, retirement note, domains and weights, official sources).
- `data/sets.json`, `data/questions/*.json`: mock sets and questions. Every question carries its exam version, domain, task, status and source.
- `data/kb.json`, `data/examples.json`, `data/examday.json`: articles, worked examples, exam-day checklist and online-exam rules.
- `assets/js/`: app (router), views (pages), engine (timed mock and domain quizzes), store (scores in the browser), auth (Supabase sign-in and sync).
- `supabase/schema.sql`: tables and row-level security for scores, study ticks and testimonials.
- `tools/smoke-test.mjs`: renders every page in Node with a stub page. Run `node tools/smoke-test.mjs . preview`.

## Content status and contentMode
`contentMode: "preview"` shows draft and placeholder content with a tag. `"public"` shows questions whose `status` is `"checked"` (answer backed by an official page) or `"reviewed"` (answer reviewed, no official page backs it yet), and hides everything else. Each question carries a visible AI-generated label that says which of the two it is (the site owner's choice, 2026-12-13); see `data/questions/REVIEW.md`.
Mark a question `"status": "checked"` with `checkedBy` and `checkedOn` only after an official page that supports its answer is in its `evidence`.
Source-check results live in `data/questions/REVIEW.md` (summary) and `data/questions/review/` (one list per batch).
Switch to `"public"` before sharing the site.

## Hosting (free), pick one
Cloudflare Pages: create a free account, Workers and Pages > Create > Pages > Upload assets, upload this folder. No build command. You get a `*.pages.dev` address. `_headers` is applied automatically.
GitHub Pages: create a public repository, add these files at the root, Settings > Pages > Deploy from branch `main` / root. You get `<user>.github.io/<repo>/`.

## Accounts (Supabase free tier)
1. Create a free Supabase project.
2. SQL editor: paste and run `supabase/schema.sql`.
3. Authentication > URL configuration: set Site URL to the hosting address and add it to Redirect URLs.
4. Project settings > API: copy the Project URL and the `anon` public key into `config.js`. Never paste the `service_role` key.
Until these are filled in, scores stay in the browser and the testimonial form shows a notice.

## Recheck before launch
Eligibility can change. Before going public, reread both pages and update the Claude hub banner (`eligibility` and `notEligible` in `data/catalog.json`) if they changed:
- Anthropic's certification eligibility page: https://anthropic-partners.skilljar.com/page/certification-eligibility (last read 2026-12-13: exams open only to people at Claude Partner Network organizations, registering with a company email; others pointed to Claude Academy).
- Claude Academy: https://academy.claude.com/ and its FAQ https://academy.claude.com/help/faq (last read 2026-12-13: courses free; passing earns a completion badge, separate from the paid, proctored certification exams).

## Open exam facts (checked 2026-12-13)
- Claude Associate question count: hidden on the site. Anthropic's certification pages (FAQ, policies, certification page) don't state it. Only the exam guide PDF v1.1 says 70 questions (60 scored). Show a count only once an Anthropic page states it, with that page linked and a last-checked date (`questions`, `scored`, `questionsSource` in `data/catalog.json`).
- Claude Associate rescheduling: not shown on the site. Anthropic's FAQ and policies pages say free changes up to 24 hours before; the exam guide v1.1 says up to 1 hour before for online and 48 hours for test centers. Settle this with Anthropic before showing any reschedule rule.
- Time limit (120 minutes) is stated on Anthropic's certification FAQ and is shown with that link.
- Exam-day and online-rules pages: every item links to the vendor policy it came from, shows its last-checked date and tells people to confirm with the vendor. Update `checkedOn` in `data/examday.json` whenever you reread a source.
