# CertPrep API: Java files and how they connect

## At a glance

The CertPrep API is 23 Java files: 17 that run the app and 6 test classes with 52 tests. It is a Spring Boot 4 app on Java 21 that talks to MySQL through plain JDBC (`JdbcTemplate`), with no JPA or Hibernate.

- **Code covered:** This repo, branch `main` at commit `37cd90a` (14 Dec 2026). `main` and `fullstack` point at the same commit.
- **Where the Java lives:** `api/src/main/java/org/certprep/api/` (app) and `api/src/test/java/org/certprep/api/` (tests).
- **What it does:** serves exams, questions, mock exam sets and exam-day rules to the Angular web app, scores finished attempts on the server and saves them.
- **Where the data comes from:** JSON files in `content/` are copied into MySQL each time the API starts. MySQL tables are built by Flyway from three SQL files (V1 to V3).
- **Not yet merged:** branch `study-guide-1` adds 2 Java files and changes 6; `security-scan-1` changes no Java (only `pom.xml`). Both are listed in the appendix.

| Package | Files | Role |
| --- | --- | --- |
| `org.certprep.api` | CertprepApiApplication | Starts the app |
| `...api.web` | ApiErrors, HealthController, Views, WebConfig | Shared pieces: error replies, JSON shapes, CORS, health check |
| `...api.exam` | ExamController, ExamRepository | Exam catalog, domains, tasks, mock sets |
| `...api.question` | QuestionController, QuestionRepository | Questions without answers, single-answer check |
| `...api.attempt` | AttemptController, AttemptRequest, AttemptService, Scorer | Score and save finished attempts, read results |
| `...api.examday` | ExamDayController | Exam-day checklist and rules |
| `...api.content` | ContentFiles, ContentLoader, ContentLoadRunner | Copy JSON content into MySQL at start-up |

## High-level flow

Five controllers reach MySQL only through `JdbcTemplate` (request path and start-up path, on `main`).

```mermaid
flowchart TD
    Browser["Browser (Angular app)"]

    subgraph Controllers
        ExamC[ExamController]
        QuestionC[QuestionController]
        AttemptC[AttemptController]
        HealthC[HealthController]
        ExamDayC[ExamDayController]
    end

    Browser --> ExamC
    Browser --> QuestionC
    Browser --> AttemptC
    Browser --> HealthC
    Browser --> ExamDayC

    ExamRepo[ExamRepository]
    QuestionRepo["QuestionRepository<br/>(NamedParameterJdbcTemplate)"]
    AttemptS[AttemptService]
    Scorer[Scorer]

    ExamC --> ExamRepo
    QuestionC --> QuestionRepo
    QuestionC --> ExamRepo
    AttemptC --> AttemptS
    AttemptS --> Scorer
    AttemptS --> ExamRepo
    AttemptS --> QuestionRepo

    Jdbc[JdbcTemplate]
    DB[(MySQL)]

    ExamRepo --> Jdbc
    QuestionRepo --> Jdbc
    AttemptS -- "saves attempts" --> Jdbc
    HealthC -- "own SQL" --> Jdbc
    ExamDayC -- "own SQL" --> Jdbc
    Jdbc --> DB

    subgraph Startup["Start-up path (before any request)"]
        Flyway["Flyway V1-V3<br/>builds the tables"]
        Runner[ContentLoadRunner]
        Loader["ContentLoader<br/>copies content/ JSON in"]
        Runner --> Loader
    end

    Flyway --> DB
    Loader --> Jdbc
```

Read it top to bottom. A browser request enters one of the five controllers. Exam and Question controllers go through the repositories, Attempt goes through AttemptService (which scores with Scorer and uses both repositories), and Health and ExamDay run their own SQL. Every path ends in JdbcTemplate, which talks to MySQL. Before any request, Flyway builds the tables and ContentLoader copies the JSON content into them.

## Endpoints

The API serves 11 endpoints, all under `/api`. The Angular app calls 10 of them through one service, `web/src/app/api/api.ts` (class `Api`); only `/api/health` and the plain question list are not called from that file.

| Method and path | Java method | Angular method in `Api` | Tables read (R) or written (W) |
| --- | --- | --- | --- |
| `GET /api/health` | `HealthController.health()` | none | questions (R) |
| `GET /api/exams` | `ExamController.list()` → `ExamRepository.findAll()` | `exams()` | exams (R) |
| `GET /api/exams/{examId}` | `ExamController.detail()` → `ExamRepository.findDetail()` | `exam()` | exams, exam\_domains, exam\_tasks, question\_sets, question\_set\_pools, question\_set\_questions, questions, exam\_sources, sources (R) |
| `GET /api/exams/{examId}/questions?domain=&task=` | `QuestionController.byExam()` | none | exams, questions, labels, exam\_domains, exam\_tasks, choices, question\_sources, sources (R) |
| `GET /api/exams/{examId}/sets/{setId}/questions` | `QuestionController.bySet()` | `setQuestions()` | as above, plus question\_sets, question\_set\_pools, question\_set\_questions (R) |
| `GET /api/exams/{examId}/domains/{domainId}/practice?task=&count=10` | `QuestionController.practice()` | `practice()` | as the plain question list, plus exam\_domains, exam\_tasks for the domain check (R) |
| `POST /api/questions/{questionId}/check` | `QuestionController.check()` | `check()` | questions, choices, labels, question\_sources, sources (R) |
| `POST /api/attempts` | `AttemptController.create()` → `AttemptService.save()` then `find()` | `saveAttempt()` | attempts, attempt\_domains, attempt\_answers, attempt\_answer\_choices (W); exam and question tables (R) |
| `GET /api/attempts/{id}` | `AttemptController.get()` → `AttemptService.find()` | `attempt()` | attempts, attempt\_domains, attempt\_answers, attempt\_answer\_choices, exams, exam\_domains, exam\_tasks, question\_sets, questions, choices (R) |
| `GET /api/attempts?examId=` | `AttemptController.recent()` → `AttemptService.recent()` | `attempts()` | as above, for the last 20 attempts (R) |
| `GET /api/exam-day?examId=` | `ExamDayController.examDay()` | `examDay()` | exam\_day\_items, exam\_day\_item\_exams, exam\_day\_item\_sources, sources (R) |

In development the Angular server on port 4200 forwards every `/api` call to `http://localhost:8080` (`web/proxy.conf.json`). `WebConfig` also lets the browser call port 8080 directly from `http://localhost:4200`.

## Every main Java file

Each of the 17 app files is listed below by package. "Calls" means the classes it uses; "Called by" means the classes that use it. Spring builds each class marked `@RestController`, `@Repository`, `@Service`, `@Component` or `@Configuration` once at start-up and hands it to the others through their constructors (constructor injection). No class uses `@Autowired` in the app code.

### CertprepApiApplication (`org.certprep.api`)

- **Kind:** entry point. **Annotation:** `@SpringBootApplication`.
- **Method:** `main(String[] args)` calls `SpringApplication.run(...)`.
- **What it does:** starts Spring Boot. Spring then scans `org.certprep.api` and every package under it for annotated classes, runs Flyway, connects to MySQL and starts the web server on port 8080.
- **Calls:** nothing in this project directly. **Called by:** the JVM (`./mvnw spring-boot:run`).

### web package

#### ApiErrors (`org.certprep.api.web`)

- **Kind:** global error handler. **Annotation:** `@RestControllerAdvice`.
- **Nested exception classes** (all extend `RuntimeException`):
  - `NotFound(message)` → HTTP 404.
  - `BadRequest(message)` and `BadRequest(message, code)` → HTTP 400. The `code` is a short tag such as `stale-questions`.
  - `Conflict(message, code)` → HTTP 409, used with code `exam-retired`.
- **Handler methods** (`@ExceptionHandler`): `notFound`, `badRequest`, `conflict`, and `invalid`, which catches Spring's own `MethodArgumentNotValidException`, `HandlerMethodValidationException`, `HttpMessageNotReadableException` and `MethodArgumentTypeMismatchException` and always answers 400 with "The request is not valid." so internal details are not echoed.
- **Private helper:** `body(status, message, code)` builds the JSON `{"message": ..., "code": ...}` (code left out when null).
- **Field:** `log` (SLF4J logger), used to log invalid requests at debug level.
- **Thrown by:** ExamController, QuestionController, AttemptController, AttemptService, and `Views.ExamView.requireOpen()`.

#### HealthController (`org.certprep.api.web`)

- **Kind:** controller. **Annotation:** `@RestController`.
- **Field:** `jdbc` (`JdbcTemplate`, injected).
- **Endpoint:** `GET /api/health` → `health()` runs `SELECT COUNT(*) FROM questions WHERE active` and returns `{"status":"ok","activeQuestions":n}`.
- **Calls:** `JdbcTemplate` only. **Called by:** nobody in the app; the README uses it to check the API is up.

#### Views (`org.certprep.api.web`)

- **Kind:** a holder for the JSON shapes the API sends back. A `final` class with a private constructor and only nested `record` types. `@JsonInclude(NON_NULL)` on most records leaves null fields out of the JSON.
- **Records:** `SourceView` (with factory `of(label, url, site)`), `EligibilityView`, `TaskView`, `DomainView`, `SetView`, `ExamView`, `LabelView`, `RoleView`, `ChoiceView`, `QuestionView`, `SetQuestionsView`, `CheckView`, `DomainResultView`, `AnswerReviewView`, `AttemptView`, `DayItemView`, `DaySectionView`, `ExamDayView`.
- **Logic inside `ExamView`:**
  - field `active` is marked `@JsonIgnore`, so it never goes to the browser.
  - `requireOpen()` throws `ApiErrors.Conflict` with code `exam-retired` when the exam is not `active` (taken out of the catalog) or is `retired`.
  - `withDetail(domains, sets, sources)` returns a copy with those three lists filled in.
- **Used by:** every controller, both repositories, AttemptService and ExamDayController.

#### WebConfig (`org.certprep.api.web`)

- **Kind:** configuration. **Annotation:** `@Configuration`, implements `WebMvcConfigurer`.
- **Method:** `addCorsMappings(registry)` allows `GET` and `POST` on `/api/**` from `http://localhost:4200` (the Angular dev server).
- **Calls / called by:** Spring MVC reads it at start-up.

### exam package

#### ExamController (`org.certprep.api.exam`)

- **Kind:** controller. **Annotations:** `@RestController`, `@RequestMapping("/api/exams")`.
- **Field:** `exams` (`ExamRepository`, injected).
- **Endpoints:** `list()` on `GET /api/exams` → `exams.findAll()`; `detail(@PathVariable examId)` on `GET /api/exams/{examId}` → `exams.findDetail(examId)`, or throws `NotFound`.
- **Calls:** ExamRepository, ApiErrors.NotFound. Returns `Views.ExamView`.

#### ExamRepository (`org.certprep.api.exam`)

- **Kind:** data access (repository). **Annotation:** `@Repository`.
- **Field:** `jdbc` (`JdbcTemplate`, injected).
- **Public methods:**
  - `findAll()` → active exams, ordered by `sort_order`.
  - `find(id)` → any exam, active or not, as `Optional<ExamView>`.
  - `findDetail(id)` → an active exam with its domains, sets and sources filled in.
  - `domains(examId)` → domains, each with its tasks (two queries: exam\_tasks, then exam\_domains).
  - `domain(examId, domainId)` → one domain.
  - `sets(examId)` → active mock sets, each with a counted `questionCount` (questions in the set's pools plus questions it names one by one).
  - `set(examId, setId)` → one set.
  - `setQuestionIds(examId, setId)` → the ids of the active questions in a set.
- **Private / static helpers:** `sources(examId)` (exam\_sources joined to sources), `set(ResultSet)`, `exam(ResultSet)` (maps a row to `ExamView`), `retired(Date)` (true when the retirement day has come, counted in UTC), `date(ResultSet, column)`.
- **Tables read:** exams, exam\_domains, exam\_tasks, question\_sets, question\_set\_pools, question\_set\_questions, questions, exam\_sources, sources. Writes nothing.
- **Called by:** ExamController, QuestionController, AttemptService, and the test ContentLoaderTest.

### question package

#### QuestionController (`org.certprep.api.question`)

- **Kind:** controller. **Annotation:** `@RestController`.
- **Fields:** `questions` (`QuestionRepository`), `exams` (`ExamRepository`), both injected; constant `MAX_PRACTICE = 50`.
- **Endpoints:**
  - `byExam(examId, domain?, task?)` on `GET /api/exams/{examId}/questions`.
  - `bySet(examId, setId)` on `GET /api/exams/{examId}/sets/{setId}/questions`: finds the set, loads its questions, shuffles them, returns `SetQuestionsView`.
  - `practice(examId, domainId, task?, count=10)` on `GET /api/exams/{examId}/domains/{domainId}/practice`: checks the domain, refuses a count outside 1 to 50, shuffles and returns up to `count` questions.
  - `check(questionId, @Valid @RequestBody CheckRequest)` on `POST /api/questions/{questionId}/check`: says whether the picked choices are right and returns the explanation, label and sources (`CheckView`).
- **Nested record:** `CheckRequest(@NotNull @Size(max = 8) List<String> choiceIds)`.
- **Helpers:** `requireExam(examId)` (finds the exam or throws `NotFound`), static `view(Question)` (turns a stored question into a public `QuestionView`: choices shuffled, no answer key, `selectCount` = number of right answers), `views(list)`.
- **Checks before serving questions:** the three GET endpoints call `requireExam(examId).requireOpen()`, so a retired or removed exam answers 409.
- **Calls:** QuestionRepository, ExamRepository, ApiErrors, Views.

#### QuestionRepository (`org.certprep.api.question`)

- **Kind:** data access. **Annotation:** `@Repository`.
- **Field:** `named` (`NamedParameterJdbcTemplate`, built in the constructor from the injected `JdbcTemplate`), so SQL can use names such as `:exam` and lists such as `IN (:ids)`.
- **Nested records:**
  - `Question(...)`: one question as stored, with the answer key. Methods `correctChoiceIds()` and `choiceViews()`. Never sent to the browser as is.
  - `Choice(id, text, correct, active)`.
  - `Filter(examId, domainId, taskId, pools, ids, activeOnly)`: optional filters; null means any.
  - private `Row(...)`: one row of the main query before choices and sources are added.
- **Methods:**
  - `find(Filter)` builds the SQL from the filters that are set, runs it, then loads choices and sources for all found questions in two more queries and assembles `Question` records.
  - `find(String id)` looks up one question, active or not. It is not called anywhere in the app code or the tests.
  - private `choices(ids, activeOnly)` and `sources(ids)`.
  - static `byId(list)` turns a list into a map keyed by question id, in order.
- **Tables read:** questions, labels, exam\_domains, exam\_tasks, choices, question\_sources, sources. Writes nothing.
- **Called by:** QuestionController and AttemptService.

### attempt package

#### AttemptController (`org.certprep.api.attempt`)

- **Kind:** controller. **Annotations:** `@RestController`, `@RequestMapping("/api/attempts")`.
- **Field:** `attempts` (`AttemptService`, injected).
- **Endpoints:**
  - `create(@Valid @RequestBody AttemptRequest)` on `POST /api/attempts`: calls `attempts.save(request)`, then `attempts.find(id)`; answers 201 Created with a `Location: /api/attempts/{id}` header and the scored `AttemptView`.
  - `get(id)` on `GET /api/attempts/{id}` → `attempts.find(id)` or `NotFound`.
  - `recent(examId?)` on `GET /api/attempts` → `attempts.recent(examId, 20)`.
- **Calls:** AttemptService, ApiErrors.NotFound.

#### AttemptRequest (`org.certprep.api.attempt`)

- **Kind:** request body (a `record`) for `POST /api/attempts`. The browser sends only which choices were picked; the server works out the score.
- **Fields and validation:** `examId` (`@NotBlank`), `mode` (`@NotBlank`; "exam" or "practice"), `setId` (needed for exam), `domainId` (needed for practice), `seconds` (`@NotNull @Min(0) @Max(86_400)`), `timeUp`, `answers` (`@NotNull @Size(max = 300)`, each `@Valid`).
- **Nested record:** `Answer(questionId @NotBlank, choiceIds @Size(max = 8), flagged)` with `chosen()` (empty list when null) and `isFlagged()`.
- **Method:** `isTimeUp()`.
- **Used by:** AttemptController, AttemptService.

#### AttemptService (`org.certprep.api.attempt`)

- **Kind:** business logic. **Annotation:** `@Service`; `save()` is `@Transactional`.
- **Fields:** `jdbc` (`JdbcTemplate`), `exams` (`ExamRepository`), `questions` (`QuestionRepository`), all injected; `json` (a Jackson `JsonMapper`); constants `MAX_PRACTICE_ANSWERS = 50` and `STALE = "stale-questions"`.
- **Nested records:** `Snapshot` (a copy of a question as shown: stem, role, choices with which were right, explanation, label, sources) with `of(Question)`, and `SnapshotChoice(id, text, correct)`.
- **Methods:**
  - `save(AttemptRequest)`: checks the mode, finds the exam and calls `requireOpen()`, works out which questions are allowed (the set's questions for an exam, the answered questions in the domain for practice), refuses unknown or doubled questions and foreign choices, fills in unanswered exam questions, scores with `Scorer.score()`, then inserts rows into attempts, attempt\_domains, attempt\_answers (with the snapshot as JSON) and attempt\_answer\_choices. Returns the new attempt id.
  - `find(id)`: reads an attempt back with per-domain results and every answer reviewed. Uses the saved snapshot when there is one (`snapshotReview`), otherwise the current question (`currentReview`).
  - `recent(examId, limit)`: newest attempts first, without the per-answer review.
  - private helpers: `snapshotReview`, `currentReview`, `text` (reads a CLOB as a string), `percent`, `bool`, `instant`.
- **Tables written:** attempts, attempt\_domains, attempt\_answers, attempt\_answer\_choices. **Read:** the same, plus exam and question tables through the repositories.
- **Calls:** ExamRepository, QuestionRepository, Scorer, ApiErrors, Views, `JdbcTemplate`. **Called by:** AttemptController.

#### Scorer (`org.certprep.api.attempt`)

- **Kind:** pure scoring logic. A `final` class with a private constructor and one static method; it is not a Spring bean and touches no database.
- **Records:** `Item(questionId, domainId, correctChoiceIds, chosenChoiceIds)`, `Scored(item, correct)`, `DomainScore(domainId, correct, total)`, `Result(items, correct, total, domains)` with `percent()`.
- **Method:** `score(List<Item>)`. A question is right only when the chosen set equals the right set exactly; an empty choice is wrong. Totals are also split by domain, in the order domains first appear.
- **Called by:** AttemptService and ScorerTest.

### examday package

#### ExamDayController (`org.certprep.api.examday`)

- **Kind:** controller with its own SQL (there is no separate repository for exam day). **Annotation:** `@RestController`.
- **Field:** `jdbc` (`JdbcTemplate`, injected). Private record `Item(id, kind, section, view)`.
- **Endpoint:** `examDay(examId?)` on `GET /api/exam-day`. Reads exam\_day\_item\_exams, exam\_day\_item\_sources joined to sources, then exam\_day\_items. Groups items by `kind`: `checklist` (grouped again by section), `end-rule`, and everything else as "if it happens". When `examId` is given, items tied to other exams are left out.
- **Returns:** `Views.ExamDayView`.

### content package

#### ContentFiles (`org.certprep.api.content`)

- **Kind:** the shape of the JSON files in `content/`. A `final` class holding nested records, each marked `@JsonIgnoreProperties(ignoreUnknown = true)` so extra JSON fields are ignored.
- **Records:** `Catalog`, `Exam` (the JSON field `short` maps to `shortName` through `@JsonProperty`), `NotEligible`, `FactSource`, `Source`, `Domain`, `Task`, `SetsFile`, `QuestionSet`, `QuestionFile`, `Question`, `Role`, `Review`, `ExamDayFile`, `ChecklistGroup`, `ChecklistItem`, `EndRule`, `IfItHappens`.
- **Used by:** ContentLoader.

#### ContentLoader (`org.certprep.api.content`)

- **Kind:** start-up loader. **Annotation:** `@Service`; `load()` is `@Transactional`.
- **Fields:** `jdbc` (`JdbcTemplate`), `dir` (the content folder, from the `certprep.content.dir` property through `@Value`), `json` (`JsonMapper`), `sourceIds` (a cache of source rows), `log`; constant `LABEL_FOR_STATUS` maps question status `checked` → label `sourced` and `reviewed` → `ai-generated`.
- **Nested record:** `Summary(exams, questions, examDayItems)`.
- **`load()` order:** cache existing sources → `loadLabels()` → read `catalog.json` → `loadExams()` → `loadQuestions()` for each exam's `questions/<examId>.json` → `loadSets()` from `sets.json` (after questions, so a set that names questions can be checked) → `loadExamDay()` from `examday.json` → log a summary.
- **Rules it enforces:**
  - Only questions with status `checked` or `reviewed` are loaded; others are skipped.
  - Exams, sets, questions and choices no longer in the files are marked `active = FALSE`, never deleted, so saved attempts still work.
  - A choice's id is the first 16 hex characters of SHA-256 of question id + text (`choiceId()`), so it stays the same across reloads and says nothing about which choice is right.
  - Every link must be `https://` with a host (`https()`), or start-up stops.
  - A set that names a question twice, or names one that is not an active question of its exam, stops start-up.
  - A question whose `exam` differs from its file, or with the same choice twice, stops start-up.
- **Helpers:** `read`, `insertExamSource`, `insertQuestionSource`, `insertDayItem`, `sourceId` (reuses or inserts a sources row), `sourceKey`, `upsert(table, key, values)` (UPDATE, then INSERT if no row changed; works on MySQL and H2), `cols`, `date`, `nonNull`.
- **Tables written:** labels, exams, exam\_sources, exam\_domains, exam\_tasks, questions, choices, question\_sources, question\_sets, question\_set\_pools, question\_set\_questions, exam\_day\_items, exam\_day\_item\_exams, exam\_day\_item\_sources, sources.
- **Called by:** ContentLoadRunner and ContentLoaderTest.

#### ContentLoadRunner (`org.certprep.api.content`)

- **Kind:** start-up hook. **Annotations:** `@Component`, `@ConditionalOnProperty(name = "certprep.content.load-on-startup", havingValue = "true", matchIfMissing = true)`; implements `ApplicationRunner`.
- **Field:** `loader` (`ContentLoader`, injected).
- **Method:** `run(args)` calls `loader.load()` once the app has started (after Flyway has built the tables).
- **Turned off by:** setting `certprep.content.load-on-startup=false`.

## Relations and call table

Every link between the app classes is one of three kinds: Spring injects one class into another's constructor (**injects**), a class calls a static method or builds a record (**uses**), or a class throws an error that another turns into a reply (**throws**).

| From | To | Kind | Which methods |
| --- | --- | --- | --- |
| ExamController | ExamRepository | injects | `findAll()`, `findDetail()` |
| QuestionController | QuestionRepository | injects | `find(Filter)` |
| QuestionController | ExamRepository | injects | `find()`, `set()`, `setQuestionIds()`, `domain()` |
| AttemptController | AttemptService | injects | `save()`, `find()`, `recent()` |
| AttemptService | ExamRepository | injects | `find()`, `set()`, `setQuestionIds()`, `domain()`, `domains()` |
| AttemptService | QuestionRepository | injects | `find(Filter)`, static `byId()` |
| AttemptService | Scorer | uses | static `score()`, records `Item`, `Result`, `Scored`, `DomainScore` |
| AttemptService | AttemptRequest | uses | reads the request and its `Answer` records |
| ContentLoadRunner | ContentLoader | injects | `load()` |
| ContentLoader | ContentFiles | uses | reads JSON into its records |
| ExamRepository, QuestionRepository, AttemptService, ContentLoader, ExamDayController, HealthController | `JdbcTemplate` (Spring) | injects | `query`, `queryForList`, `queryForObject`, `update` |
| QuestionRepository | `NamedParameterJdbcTemplate` (Spring) | builds in constructor | `query` with named parameters |
| Controllers, repositories, AttemptService | Views | uses | build and return the `...View` records |
| QuestionController, AttemptService | `Views.ExamView` | uses | `requireOpen()` |
| ExamController, QuestionController, AttemptController, AttemptService, `ExamView.requireOpen()` | ApiErrors | throws | `NotFound`, `BadRequest`, `Conflict` |
| Spring MVC | ApiErrors | handles | turns those exceptions and validation errors into 400, 404 or 409 JSON |
| Spring MVC | WebConfig | reads at start-up | CORS for `http://localhost:4200` |
| JVM | CertprepApiApplication | starts | `main()` |

No controller talks to another controller, and no repository calls a service. Data flows one way: controller → service (only for attempts) → repository → `JdbcTemplate` → MySQL. Two controllers, HealthController and ExamDayController, skip the repository layer and run their SQL directly.

## Worked example: take mock "Test 1" and submit it

This traces the exact case the test `ApiTest.finishingAnExamScoresItAndSavesTheAttempt()` runs: the Claude exam (`ccao-f`), set `t1` ("Test 1", 14 questions), one answer right, one wrong, 12 left blank. The API answers 1 right out of 14, 7%.

### Part 1: start the exam (load the questions)

1. The Angular take-exam page calls `Api.setQuestions('ccao-f', 't1')`, which sends `GET /api/exams/ccao-f/sets/t1/questions`. The dev server forwards it to port 8080.
2. Spring MVC matches the path to `QuestionController.bySet(examId, setId)`.
3. `requireExam("ccao-f")` calls `ExamRepository.find()`, which runs `SELECT * FROM exams WHERE id = ?` and maps the row with `exam(rs)`. `retired()` compares `retires_on` with today in UTC.
4. `ExamView.requireOpen()` passes because the exam is active and not retired. (Otherwise `ApiErrors.Conflict` → 409 with code `exam-retired`.)
5. `ExamRepository.set("ccao-f", "t1")` calls `sets()` and picks `t1`, giving its name, minutes and question count. A missing set throws `NotFound` → 404.
6. `ExamRepository.setQuestionIds()` returns the ids of active questions in the set's pools or named in `question_set_questions`.
7. `QuestionRepository.find(new Filter("ccao-f", null, null, null, ids, true))` runs three queries: questions joined to labels, exam\_domains and exam\_tasks; then choices; then question\_sources joined to sources.
8. The controller shuffles the questions; `view()` shuffles each question's choices and drops the answer key, keeping only `selectCount`.
9. Spring turns the `SetQuestionsView` record into JSON (Jackson) and sends 200 OK. The browser now has 14 questions and no answers.

### Part 2: submit the finished attempt

1. The browser calls `Api.saveAttempt(...)`, which sends `POST /api/attempts` with `{"examId":"ccao-f","mode":"exam","setId":"t1","seconds":600,"timeUp":false,"answers":[...2 answers...]}`.
2. Spring reads the JSON into an `AttemptRequest` record and runs the `@Valid` checks (`examId` not blank, `seconds` 0 to 86,400, at most 300 answers, at most 8 choices each). A failure goes to `ApiErrors.invalid()` → 400 "The request is not valid."
3. `AttemptController.create()` calls `AttemptService.save(request)`. Because `save()` is `@Transactional`, every insert that follows either all lands or none does.
4. `save()` checks the mode is "exam" or "practice", finds the exam, and calls `requireOpen()` again.
5. For exam mode it checks `setId` is present, confirms the set exists, and loads the allowed questions for `t1` with `setQuestionIds()` and `QuestionRepository.find()`, keyed by id with `byId()`.
6. It walks the 2 answers: each question must be in the set and each choice must belong to it, or it throws `BadRequest` with code `stale-questions`; a question answered twice is refused.
7. It adds the 12 missing questions as blank answers, so the total is 14.
8. It builds one `Scorer.Item` per question (right choice ids vs chosen ids) and calls `Scorer.score()`. Result: 1 right of 14, split by domain.
9. It inserts one row into `attempts` (exam id, exam version, mode, set id, correct 1, total 14, seconds, time up, finished time) and reads back the new id with `GeneratedKeyHolder`.
10. It inserts one `attempt_domains` row per domain, one `attempt_answers` row per question (right or wrong, flagged, and a JSON `snapshot` of the question as shown), and one `attempt_answer_choices` row per picked choice.
11. Back in the controller, `AttemptService.find(id)` reads it all again: the attempt row, domain tallies, picked choices, answer rows, and the current questions. For each answer with a snapshot, `snapshotReview()` builds the review from the copy.
12. The controller answers 201 Created with `Location: /api/attempts/{id}` and the `AttemptView`: `correct` 1, `total` 14, `percent` 7, `setName` "Test 1", per-domain results and 14 reviewed answers.
13. The results page can later call `GET /api/attempts/{id}` (`AttemptController.get()` → `find()`) and the exam page can list recent attempts with `GET /api/attempts?examId=ccao-f`.

## Wiring: pom.xml, properties and migrations

Java reaches MySQL through one chain: the MySQL JDBC driver, a connection pool Spring Boot sets up from `application.properties`, and a `JdbcTemplate` that Spring injects into every class that runs SQL.

### pom.xml (`api/pom.xml`)

| Dependency | What it brings |
| --- | --- |
| `spring-boot-starter-parent` 4.2.0 (parent) | Spring Boot versions for everything below; `java.version` 21 |
| `spring-boot-starter-webmvc` | Web server, `@RestController`, JSON with Jackson |
| `spring-boot-starter-jdbc` | `JdbcTemplate`, connection pool, `@Transactional` |
| `spring-boot-starter-validation` | `@Valid`, `@NotBlank`, `@Size` and other checks |
| `spring-boot-starter-flyway` + `flyway-mysql` | Runs the `V<n>__*.sql` migrations at start-up |
| `mysql-connector-j` (runtime) | The MySQL JDBC driver |
| `spring-boot-starter-webmvc-test`, `spring-boot-starter-jdbc-test`, `h2` (test only) | MockMvc, test helpers and an in-memory database for tests |
| `spring-boot-maven-plugin` | `./mvnw spring-boot:run` and packaging |

### application.properties (`api/src/main/resources/`)

- `server.port=8080` and `server.address=127.0.0.1`: only this computer can reach the API, because there is no sign-in yet.
- `spring.config.import=optional:file:./local.properties`: the MySQL password is read from `api/local.properties`, which Git ignores. The repo file leaves `spring.datasource.password` empty.
- `spring.datasource.url=jdbc:mysql://localhost:3306/certprep`, user `certprep`.
- `spring.flyway.enabled=true`, `baseline-on-migrate=true`, `baseline-version=1`: a database made by the first build (before Flyway) is recorded as version 1 and upgraded from V2.
- `certprep.content.dir=../content` (read by ContentLoader through `@Value`) and `certprep.content.load-on-startup=true` (read by ContentLoadRunner's `@ConditionalOnProperty`).

`api/src/test/resources/application-test.properties` replaces the database with in-memory H2 in MySQL mode for tests that use `@ActiveProfiles("test")`.

### Flyway migrations (`api/src/main/resources/db/migration/`)

| File | What it creates |
| --- | --- |
| `V1__baseline.sql` | The 18 starting tables: exams, sources, exam\_sources, exam\_domains, exam\_tasks, labels, question\_sets, question\_set\_pools, questions, choices, question\_sources, attempts, attempt\_domains, attempt\_answers, attempt\_answer\_choices, exam\_day\_items, exam\_day\_item\_exams, exam\_day\_item\_sources. Uses `IF NOT EXISTS`. |
| `V2__set_questions.sql` | Table `question_set_questions`, so a set can name its questions one by one (full exam 1 uses it to follow the domain weights). |
| `V3__attempt_answer_snapshots.sql` | Column `attempt_answers.snapshot` (MEDIUMTEXT, JSON copy of the question as shown). |

### Start-up order

1. `CertprepApiApplication.main()` starts Spring Boot.
2. Spring reads the properties and opens the MySQL connection pool.
3. Flyway runs any migration not yet recorded in `flyway_schema_history`.
4. Spring builds the beans and injects them: repositories get `JdbcTemplate`, controllers get repositories, and so on.
5. The web server starts on 127.0.0.1:8080.
6. `ContentLoadRunner.run()` calls `ContentLoader.load()`, which copies `content/*.json` into the tables in one transaction. If a rule fails (for example a non-https link), start-up stops with the reason.

## Test files

Six test classes with 52 `@Test` methods, under `api/src/test/java/org/certprep/api/`. Five start the whole app with `@SpringBootTest` and `@ActiveProfiles("test")`, so they run against in-memory H2 with the real Flyway migrations and the real `content/` folder loaded at start-up. `ScorerTest` is a plain unit test with no Spring at all. Tests that change data use `@Transactional`, so each change is rolled back when the test ends.

| Test class | Tests | Kind | What it checks |
| --- | --- | --- | --- |
| `MigrationTest` | 2 | `@SpringBootTest` | Flyway applied versions 1, 2, 3 in order; a database made by the first build (V1 tables, no Flyway history) is recorded as baseline 1 and upgraded to 3 with its data kept. |
| `attempt/AttemptSnapshotTest` | 2 | `@SpringBootTest` + `@AutoConfigureMockMvc`, `@Transactional` | A saved result still shows the question as it was shown after the content is edited; an attempt from before snapshots (snapshot NULL) shows the current question. |
| `attempt/ScorerTest` | 5 | Plain JUnit, calls `Scorer.score()` directly | Single answer right only with the right choice; multiple response needs every right choice and nothing else; unanswered counts as wrong; split by domain in first-seen order; percent rounded, 0 when no questions. |
| `content/ContentLoaderTest` | 16 | `@SpringBootTest` | Both exams in catalog order; all 261 questions active; labels from review status; every question has right and wrong choices; full exam sets resolve to 70 each and full exam 1 shares none with full exam 2; a set naming an unknown or hidden question stops the load; non-https question, exam-day and eligibility links stop the load (each copies `content/` to a temp folder and edits one file); eligibility banner kept; exam-day items keep source and checked date; removed exams and sets are no longer listed; loading again changes nothing. |
| `exam/FullMockBalanceTest` | 2 | `@SpringBootTest` + MockMvc | Largest-remainder targets for the Claude exam (70 questions: 11/14/10/13/10/12); every full mock is within 1 question of its domain targets. |
| `web/ApiTest` | 25 | `@SpringBootTest` + `@AutoConfigureMockMvc` | Calls the real endpoints through MockMvc: exam list and detail, unknown exam is 404, questions come without answer keys, select counts, filtering, practice limits, /check behaviour, invalid requests give the plain 400 message, finishing an exam scores and saves it, practice scores only answered questions, foreign answers rejected, the stale-questions code, retired exams (today, tomorrow, removed) refuse new work but keep old results, exam-day items and filter, health count. |

The tests use `@Autowired` field injection (allowed in tests); the main code never does.

## Appendix: Java changes on branches not yet merged

Nothing below is on `main` (37cd90a). It is listed so the lead knows what is waiting. Read from the remote branches on 2026-12-15.

### Branch `study-guide-1` (5fab83e, 2 commits ahead of main)

Commits: "Show whether the site owner has checked each question" (3cc0235) and "Port the study guide: 10 articles and 6 worked examples" (5fab83e).

**New files**

| File | What it does |
| --- | --- |
| `study/StudyGuideController` | `@RestController`, no class-level path. `GET /api/exams/{examId}/articles?domain=` lists article summaries; `GET /api/articles/{articleId}` returns one article (404 if missing); `GET /api/exams/{examId}/examples` lists worked examples. Private `requireListed()` throws `NotFound` unless `ExamRepository.find()` returns an active exam. Readable for retired exams, since reading changes nothing. |
| `study/StudyGuideRepository` | `JdbcTemplate`. Public `articles()`, `article()`, `examples()`; private `tasks()`, `sections()`, `sources()`, `day()`. Reads tables `articles`, `article_tasks`, `article_sections`, `article_section_items`, `article_sources`, `worked_examples`, joined to `exam_domains`, `exam_tasks` and `sources`. |
| `V4__owner_checks.sql` | Adds `questions.owner_checked` (BOOLEAN, default FALSE) and `questions.owner_checked_on` (DATE). |
| `V5__study_guide.sql` | Creates the six study guide tables above. |
| Test `question/OwnerCheckTest` | Owner-checked status on questions and counts on sets. |
| Test `study/StudyGuideTest` | The three study guide endpoints. |

**Changed files**

- `content/ContentLoader`: new `loadOwnerChecks()` (copies `content/owner-checks.json` into the V4 columns), `loadStudyGuide()` (loads `content/articles.json` and `content/examples.json`), `requireTask()` and `insertArticleItem()`.
- `content/ContentFiles`: new records `OwnerChecksFile`, `OwnerCheck`, `ArticlesFile`, `Article`, `Section`, `ExamplesFile`, `Example`.
- `web/Views`: `SetView` gains an owner-checked count; new `ArticleSummaryView`, `ArticleSectionView`, `ArticleView`, `ExampleView`.
- `exam/ExamRepository`, `question/QuestionRepository`, `question/QuestionController`, `attempt/AttemptService`: small changes to carry the owner-checked flag and count.
- Test `MigrationTest`: expects versions up to 5.

No HTTP endpoint sets the owner-checked flag; the commit says this is because there is no sign-in yet.

### Branch `security-scan-1` (aa1bd83, 3 commits ahead of main)

No Java file changes. In `api/pom.xml` it adds `cyclonedx-maven-plugin` 2.9.3, which writes every resolved dependency (test scope included) to `target/bom.json` when run as `./mvnw cyclonedx:makeBom`. It is not bound to any build phase. The rest of the branch is CI scanning scripts, Dependabot settings and a README note.
