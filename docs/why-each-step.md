# CertPrep API: why each step is built this way

This is the companion to "CertPrep API: Java files and how they connect". That document says what each file does. This one walks through the API in the order things happen and says **why** each step is built the way it is. It covers branch `main` at commit 37cd90a.

Each reason says where it comes from:

- **README**: the project's README file.
- **Commit**: a commit message on `main` (short id given).
- **Code comment**: a comment written in the Java file itself.
- **Test**: a test that checks this behaviour on purpose.
- **Inferred**: nothing written in the repo states the reason. It is my reading of the code, and the lead should confirm it.

## 1. The big picture

In plain words: the site has three parts. The Angular app runs in the browser and draws the pages. The Spring Boot API (the Java code) answers questions like "give me this exam's questions" and "score this finished exam". MySQL stores everything. The browser never talks to MySQL directly; it always goes through the API.

| Choice | Why | Source |
| --- | --- | --- |
| Split into web (Angular), API (Spring Boot) and database (MySQL) | This is the full-stack version that replaced the earlier static site, which is kept in `static-site/` for reference only. | Commit 0a39562, README |
| Questions and exam facts live as JSON in `content/`, not typed into MySQL | People edit the JSON, restart the API, and MySQL is updated. The files are the one place content is changed. | README |
| API answers only on `127.0.0.1` (this computer) | There is no sign-in yet, so the API is not opened to the network. | README ("The API only answers on this computer (localhost), since there is no sign-in yet"), `application.properties` |
| Java 21, Spring Boot 4, Maven | Spring Boot gives a ready web server, JSON handling, database connections and the wiring of classes, so the project only writes its own logic. Why these versions over others is not written down. | Inferred |

## 2. Step one: the API starts

In plain words: before anyone can use the site, the API has to start, connect to MySQL, make sure the tables exist and are up to date, and copy the latest content from the JSON files into those tables.

### 2a. Reading settings and the password

| Choice | Why | Source |
| --- | --- | --- |
| The MySQL password goes in `api/local.properties`, which Git ignores, read through `spring.config.import` | So the password is never committed. The repo file leaves the password empty and examples say `CHANGE_ME`. | Commit 0a39562 ("No passwords or keys: api/local.properties is gitignored"), README step 5 |
| `certprep.content.dir=../content` is a setting, not hard-coded | Tests copy `content/` to a temporary folder and point the loader at it, to check that bad content stops the load. | Test (`ContentLoaderTest`); the reason for making it a setting is Inferred |

### 2b. Flyway builds and upgrades the tables

Flyway is a tool that runs numbered SQL files (`V1__…`, `V2__…`) once each, in order, and records what it ran in a table called `flyway_schema_history`.

| Choice | Why | Source |
| --- | --- | --- |
| Use Flyway instead of one `schema.sql` file | `V1__baseline.sql` is the existing schema unchanged, "so later changes ship as new migrations". A database is upgraded step by step instead of rebuilt. | Commit da41110 |
| Never edit a migration that has already run | Flyway checks the files it already ran; an edited one makes the API refuse to start. To change the schema, add the next number. | README ("Changing the database") |
| `baseline-on-migrate=true`, `baseline-version=1` | A database made by the first full-stack build (before Flyway) has the V1 tables but no history. Flyway records it as version 1 and applies V2 and V3, so the saved data is kept. | Commit ae3fdef, Test (`MigrationTest`) |
| `V1` uses `CREATE TABLE IF NOT EXISTS` | Same goal: it is the old schema, safe to meet a database that already has those tables. | Inferred from commit ae3fdef |
| `V2` adds `question_set_questions` | Full exam 1 now names its 70 questions one by one so it can match the exam guide's domain weights. | Commit 82e25bb |
| `V3` adds `attempt_answers.snapshot` | So a saved result keeps the question as it was shown (see step 5). | Commit ca68eaf |

### 2c. The content is copied into MySQL

`ContentLoadRunner` runs once after start-up and calls `ContentLoader.load()`, which reads `content/*.json` (shaped by the records in `ContentFiles`) and writes the rows.

| Choice | Why | Source |
| --- | --- | --- |
| Load on every start | "Edit these, restart the API, and MySQL is updated." | README |
| Rows are updated in place (upsert) and removed questions are marked inactive, never deleted | "Safe to run on every start… questions or choices that are no longer in the files are marked inactive instead of deleted, so saved attempts keep working." | Code comment (`ContentLoader`), README, Test (`loadingAgainChangesNothing`) |
| Exams taken out of the catalog stay in the table | "Old results point at them", so they stay but are no longer listed. | Code comment (`ContentLoader`) |
| `upsert()` does UPDATE first, then INSERT if nothing changed | "Works on MySQL and H2", so the same code runs in production and in tests. | Code comment (`ContentLoader`) |
| Choice ids are made from SHA-256 of the question id and the choice text | "Stable, opaque id: the same question and text always give the same id." Stable means a reload gives the same ids; opaque means the id gives no hint which choice is right, which matters because results list choices ordered by id. | Code comments (`ContentLoader`, `AttemptService`) |
| Only questions with certain review statuses are loaded | "Anything else (drafts, placeholders) stays out." | Code comment (`ContentLoader`) |
| Status `checked` gets the label "sourced", `reviewed` gets "ai-generated" | Every question must show an honest label: either backed by a linked official page, or AI-generated to follow the exam guide. | README ("Content rules the app keeps") |
| Every link must be `https://` with a host, or the API won't start | A content rule: the site shows only secure links, and a bad link is caught at start-up, not by a visitor. | Commit f241875 (P2.11), README, Tests in `ContentLoaderTest` |
| Sets are loaded after questions | "So a set that names its questions can be checked against them." A set naming an unknown or hidden question stops the load. | Code comment (`ContentLoader`), Commit 82e25bb |
| `load()` is one `@Transactional` unit | If any rule fails part way, nothing is half-written; the database keeps the last good content. | Inferred |
| Loading can be turned off with `certprep.content.load-on-startup=false` | The switch exists (`@ConditionalOnProperty` on `ContentLoadRunner`). Who uses it is not written; it would let the app start without reloading content. | Code comment states the switch; the use is Inferred |

## 3. Step two: a request arrives

In plain words: the Angular app sends an HTTP request such as `GET /api/exams`. During development Angular's proxy forwards `/api` to the API on port 8080. Spring finds the controller method for that address, checks the input, runs it, and turns the answer into JSON.

| Choice | Why | Source |
| --- | --- | --- |
| One controller per area: exams, questions, attempts, exam day, health | Each group of addresses lives in one small file, so it is easy to find where `/api/attempts` is handled. | Inferred |
| Classes get what they need through their constructor (no `@Autowired` in main code) | Fields can be `final`, a class shows its needs in one place, and tests could build it by hand. This is the usual Spring style. | Inferred |
| `WebConfig` allows CORS from `http://localhost:4200` | "The Angular dev server proxies /api, but allow its address directly too." | Code comment (`WebConfig`) |
| Input checks with `@Valid`, `@NotBlank`, `@Size`, `@Min`, `@Max` (for example at most 8 choices per answer, at most 300 answers, time 0 to 86400 seconds, practice count 1 to 50) | Requests that are malformed or far too big are refused before any database work. The exact limits are not explained in writing. | Tests (`checkingRejectsAnOversizedAnswer`); the limits' reasons are Inferred |
| `ApiErrors` turns every error into a small JSON body | "Turns errors into a small JSON body: {"message": "..."}." The web app can show the message. | Code comment (`ApiErrors`) |
| Bad input always gets the same plain message, "The request is not valid." | So the API never echoes internal error details back to the browser. | Test (`invalidRequestsDoNotEchoInternalErrors`) |
| Errors can carry a `code` such as `stale-questions` or `exam-retired` | "code lets the web app tell this error apart without reading the message." | Code comment (`ApiErrors`), Commit f241875 |
| 409 Conflict for a retired exam | "The request is fine but the thing it acts on doesn't allow it now, e.g. a retired exam." | Code comment (`ApiErrors`) |
| Answers sent back are records in `Views`, separate from the database records | The stored question includes the answer key and is "never sent to the browser as is". Views carry only what the page needs. Null fields are left out of the JSON. | Code comments (`QuestionRepository`, `Views`) |

## 4. Step three: reading exams and questions

In plain words: the exam page and a mock exam ask for an exam's details and its questions. The API reads them from MySQL through the repositories and sends them without the answers.

| Choice | Why | Source |
| --- | --- | --- |
| Plain SQL with `JdbcTemplate`, no JPA/Hibernate | The first full-stack commit chose JdbcTemplate. No reason is written. The SQL is visible in the code, and the same queries run on MySQL and H2. | Commit 0a39562 states the choice; the reason is Inferred |
| `QuestionRepository.find(Filter)` builds its SQL from optional filters with `NamedParameterJdbcTemplate` | One method serves "all questions", "one domain", "one task" and "these ids" ("Null means any"). Named parameters keep the values out of the SQL text, which protects against SQL injection. | Code comment (`QuestionRepository`); the injection point is Inferred |
| Questions go out without answer keys, choices in a fresh random order | "Serves questions without their answers." Mock exams are scored on the server. | Code comment (`QuestionController`), README |
| `POST /api/questions/{id}/check` still returns the key for one question | Practice mode needs it. The server has no exam session to tell a running mock from practice (that needs sign-in), so mock scores are on the honour system for now. | Commit 3e4ee01, README |
| Only answers still in the bank count when checking | "So an edited answer's old wording can never be 'right'." | Code comment (`QuestionController`) |
| An exam retires at the start of its retirement day, counted in UTC | "So the answer doesn't depend on where the server runs." | Code comment (`ExamRepository`) |
| A retired or removed exam serves no questions and takes no new attempts, but old results stay readable (`requireOpen()`) | Visitors shouldn't practise for an exam version that is gone, but their history stays. | Code comment (`Views`), Commits f241875, 478a509, 37cd90a |
| Each full mock follows the exam guide's domain weights, rounded by largest remainder | So a mock exam is balanced like the real exam. `FullMockBalanceTest` fails if any domain is more than 1 question off. | Commit 82e25bb, README, Test |
| Practice gives 1 to 50 random questions from one domain | The range is in the code (`MAX_PRACTICE`). Why 50 is not written. | Inferred |

## 5. Step four: finishing an exam or practice quiz

In plain words: when you press Submit, the browser sends which choices you picked. The API scores them itself, saves the attempt, and returns the result page's data.

| Choice | Why | Source |
| --- | --- | --- |
| The browser sends only the picked choices; the server works out the score | "The browser only says which choices were picked; the server works out the score." So a score can't be faked by editing the browser's numbers. | Code comment (`AttemptRequest`), README |
| `Scorer` is its own small class with a static `score()` | It does pure arithmetic with no database, so `ScorerTest` can test it directly without starting Spring. | Inferred from `ScorerTest` |
| A question is right only when the chosen set equals the right set exactly | Multiple-response questions need every right choice and nothing else; there is no part marks. Unanswered counts as wrong. | Code comment (`Scorer`), Tests (`ScorerTest`) |
| `AttemptService.save()` is `@Transactional` | The attempt, its domain scores, its answers and their choices are written together or not at all. | Inferred |
| Errors from answers that no longer match the bank carry `stale-questions` | The content may have changed while a mock was open; the web app can tell this apart from other errors. | Commit f241875, Code comment (`AttemptService`) |
| Each answer saves a JSON snapshot of the question as shown (V3) | "Editing or reloading content no longer changes old results." Answers saved before V3 have no copy and fall back to current content. | Commit ca68eaf, README, Tests (`AttemptSnapshotTest`) |
| The new attempt is returned with 201 Created and a Location header | Standard REST style: it says a new thing was made and where to read it. | Inferred |
| The mock deadline lives in the browser only | The server doesn't record when an exam started, so clearing browser data restarts the clock. Written as a known limit. | README, Commit 37cd90a |
| Attempts are saved without a user | There is no sign-in yet. | README ("Not in this version") |

## 6. Two controllers that skip the repository layer

| Choice | Why | Source |
| --- | --- | --- |
| `HealthController` runs one `SELECT COUNT(*)` itself | It is a single small query used in one place. The README uses it as the set-up check: `/api/health` should show `"activeQuestions":261`. | README step 7; skipping a repository is Inferred |
| `ExamDayController` runs its own SQL | Exam-day items are read only here, so a separate repository would add a file for one query. Every item carries its vendor source and last-checked date. | Code comment (`ExamDayController`); skipping a repository is Inferred |

## 7. Why the tests are set up this way

| Choice | Why | Source |
| --- | --- | --- |
| Tests use in-memory H2 in MySQL mode | "The API tests need no MySQL", so anyone (and GitHub) can run them. | README step 10 |
| Most tests start the whole app (`@SpringBootTest`) with the real migrations and content | They check the real wiring and the real 261 questions, not a mock-up. | Inferred |
| `MigrationTest` builds a first-build database and upgrades it | To prove the baseline upgrade keeps data. It was also checked once by hand on MySQL 8.0, not yet on 8.4 or a Mac. | Commits ae3fdef, 478a509, README |
| Tests run on GitHub Actions on every push | So a broken change is caught before it is merged. | Commit 079c414, README |

## 8. Known limits and loose ends

- No sign-in yet, so mock scores are honour-system and attempts have no owner. (README)
- The mock deadline is kept in the browser only. (README)
- The upgrade from the first build was checked by hand only on MySQL 8.0 on Linux. (README)
- `QuestionRepository.find(String id)` has no callers in main code or tests. It may be left over. (Found while reading the code)
- Two branches are not merged yet: `study-guide-1` (study guide and owner checks, migrations V4 and V5) and `security-scan-1` (dependency scanning). See the appendix of the companion document.
