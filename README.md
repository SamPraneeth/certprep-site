# CertPath full stack: MySQL + Spring Boot + Angular

Free practice for the Claude Certified Associate (CCAO-F) and AWS Certified Cloud Practitioner (CLF-C02) exams.

- **db/**: one script that creates the `certprep` database and user.
- **api/**: Spring Boot 4 (Java 21, Maven, JdbcTemplate) on port 8080. When it starts, Flyway creates or upgrades the tables (from `api/src/main/resources/db/migration`), then the API loads every exam, question and exam-day item from `content/` into MySQL.
- **web/**: Angular 22 on port 4200. Exam list, exam page, timed mock exam, one-domain practice quiz, results and exam day, all read from the API.
- **content/**: the questions and exam facts as JSON. Edit these, restart the API, and MySQL is updated (questions taken out are hidden, never deleted, so old results still work).
- **static-site/**: the earlier static version of the site (the files on the `main` branch), kept here for reference. The full-stack app doesn't use it.

## Content rules the app keeps

- Every question shows an AI-generated label. Questions backed by an official page say "answer backed by the linked official page" and list that page under **Supported by**. The others say "AI-generated to follow the official exam guide · not yet backed by an official source" and list official pages only as **Background**.
- The Claude exam page says only Claude Partner Network staff with a company email can take the exam, and points everyone else to Anthropic's free Claude Academy courses (completion, not certification).
- The Claude question count is not shown, because Anthropic's certification pages don't state it yet.
- Every exam-day item links the vendor's policy, shows when it was last checked, and says to confirm with the vendor.
- Question lists (mock exams, practice, browsing) never include answer keys, and mock exams are scored on the server. The key for any one question is still available from `POST /api/questions/{id}/check`, which practice mode uses, and nothing stops someone who is signed in from calling it during a mock exam. Requiring sign-in doesn't close this: looking up answers is no longer anonymous, but accounts are free and need no email check, and the server still doesn't know when a mock exam is running. Closing it needs a server-side exam session (the server records the start, refuses `check` for that exam's questions until the attempt is submitted, and checks the time limit). Until then, treat mock scores as honour-system.
- Every full mock exam follows the exam guide's domain weights. Each domain's target is its weight × the question count, rounded by largest remainder (ties go to the lower domain number), and `FullMockBalanceTest` fails if any domain is more than 1 question off. Full exam 1 names its 70 questions in `content/sets.json`: D1 11, D2 14, D3 10, D4 13, D5 10, D6 12.
- A result shows each question as it was when the attempt was taken (stem, answers, explanation, label and sources are copied with the attempt). Attempts saved before this copy existed show the current question.
- An exam whose retirement date has come (counted in UTC) takes no new attempts, serves no mock or practice questions and shows a notice on its page; earlier results stay viewable, and a mock left open in the browser can be discarded. An exam taken out of `content/catalog.json` is treated the same way, and its page is gone.
- Every link in the content must be an `https://` address, or the API won't start.
- A mock exam's deadline is kept in this browser only (with its answers, in local storage). The server doesn't record when an exam started and doesn't check the time sent with an attempt, so clearing browser data or switching browsers starts the clock again.

## Run it on your Mac (Apple Silicon)

These steps assume this project's files are in your `cert_prep_site` folder in your home folder (so this README is at `~/cert_prep_site/README.md`). Your MySQL password for the app goes in only two places: the MySQL prompt in step 4 and the file `api/local.properties` in step 5. That file is ignored by Git, so the password never gets committed.

1. Install **Java 21** (Temurin 21 LTS, macOS aarch64 .pkg from adoptium.net), **Node 24 LTS** (macOS installer from nodejs.org) and **MySQL 8.4 LTS** (macOS ARM64 DMG from dev.mysql.com). During the MySQL install, choose a root password and keep it somewhere safe.
2. Open Terminal and check the installs:
   ```sh
   java -version
   node -v
   /usr/local/mysql/bin/mysql --version
   ```
   You should see 21, v24 and 8.4.
3. Make sure MySQL is running: System Settings → MySQL → Start MySQL Server.
4. Create the database and its user. Open the MySQL prompt (it asks for the root password from step 1):
   ```sh
   /usr/local/mysql/bin/mysql -u root -p
   ```
   At the `mysql>` prompt, paste these three lines, with a password you choose in place of `CHANGE_ME`, then type `exit`:
   ```sql
   CREATE DATABASE IF NOT EXISTS certprep CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
   CREATE USER IF NOT EXISTS 'certprep'@'localhost' IDENTIFIED BY 'CHANGE_ME';
   GRANT ALL PRIVILEGES ON certprep.* TO 'certprep'@'localhost';
   ```
   (The same lines are in `db/create-database.sql`. Don't put your password in that file.)
5. Give the API the same password:
   ```sh
   cd ~/cert_prep_site
   cp api/local.properties.example api/local.properties
   open -e api/local.properties
   ```
   Replace `CHANGE_ME` with your password, then save.
6. Start the API (the first run downloads Maven and the libraries, so it takes a few minutes):
   ```sh
   cd ~/cert_prep_site/api
   chmod +x mvnw
   ./mvnw spring-boot:run
   ```
   Wait for `Content loaded`. Leave this window open.
7. In a browser, open http://localhost:8080/api/health. It should show `"activeQuestions":261`.
8. Open a second Terminal window and start the web app:
   ```sh
   cd ~/cert_prep_site/web
   npm install
   npm start
   ```
9. Open http://localhost:4200. Pick an exam, take a mock exam, and press **Submit exam**. The results page shows your score and each answer with its label. The attempt is saved in MySQL.
10. To run the tests (the API tests need no MySQL; GitHub runs both on every push, see `.github/workflows/test.yml`):
    ```sh
    cd ~/cert_prep_site/api && ./mvnw test
    cd ~/cert_prep_site/web && npm test
    ```
    With the API still running, `cd ~/cert_prep_site/web && npm run test:live` checks the web app against your real database.

To stop: press Control-C in both Terminal windows. The API only answers on this computer (localhost). Keep it that way for now: the sign-in cookies are sent over plain HTTP, and there's no limit on wrong passwords yet (see **Sign-in** below).

If you use Homebrew instead: `brew install openjdk@21 node@24 mysql@8.4`, then `brew services start mysql@8.4`. These three are installed off the PATH, so follow the "add to your PATH" lines that `brew info openjdk@21`, `brew info node@24` and `brew info mysql@8.4` print. Homebrew's MySQL has no root password at first, so step 4 is `mysql -u root`.

### If something goes wrong

- **Access denied for user 'certprep'@'localhost'**: the password in `api/local.properties` doesn't match step 4.
- **Public Key Retrieval is not allowed**: add the second line shown in `api/local.properties.example` to `api/local.properties`.
- **Port 8080 or 4200 already in use**: another program is using it. Close it, or for the API add `server.port=8081` to `api/local.properties` and change the port in `web/proxy.conf.json` to match.
- **The web page says it couldn't reach the API**: the API window from step 6 has stopped. Start it again.

## Sign-in

You need a free account (email and password, made on **Create account**) for everything except the home page. Signed out, every exam, practice, result and exam-day page sends you to **Sign in** and brings you back afterwards, and the API refuses every call except the health check, the exam list on the home page and the sign-in calls (401, or 403 for a POST without the form token). Your results belong to your account, and you see them on any browser where you sign in. Nobody sees anyone else's results: opening someone else's result by its number says it doesn't exist.

- **Passwords:** at least 10 characters (at most 72 bytes, a limit of BCrypt), stored only as a BCrypt hash (cost 12). Emails are matched without regard to case or spaces at the ends, and an accented letter counts the same whether it was typed as one character or as a letter plus an accent (Unicode NFC).
- **Staying signed in:** a session cookie (`JSESSIONID`, readable only by the API, same-site), kept in the API's memory. It ends after 12 hours without use, when you press **Sign out**, or when the API restarts. Sign-in and sign-up give a new session id, so an id someone planted before can't be reused.
- **Forms:** every POST must carry the `XSRF-TOKEN` cookie's value in an `X-XSRF-TOKEN` header. The Angular app does this by itself; a call without it gets 403 and "The page is out of date." The token is replaced at sign-in, sign-up and sign-out.
- **Results saved before this version** have no owner. They still open from their link for anyone signed in, but they aren't listed for anyone. To claim them for your account, run this once in MySQL after you've created the account (put in your own email):
  ```sql
  UPDATE attempts SET user_id = (SELECT id FROM users WHERE email = 'you@example.com') WHERE user_id IS NULL AND guest_key IS NULL;
  ```
- **If the sign-in ends while an exam is open** (the API restarted, or 12 hours passed), **Submit exam** saves nothing. The page says you were signed out, keeps your answers and offers **Sign in again**; after signing in, the exam opens where you left it and you submit it to your account. A practice quiz says the same, but after signing in you take it again.
- **Mock exams in progress** are kept in the browser under the account that started them, so on a shared computer nobody can pick up someone else's. **Sign out** clears every one of them, and a tab still open on an exam closes it within a second instead of saving it again.
- **Not done yet:** no email check, password reset or account deletion (no email is sent), no limit on wrong password tries, and the cookies aren't marked Secure because the app runs on plain HTTP on your own computer. All of these must be added before the site is put on the internet. Creating an account with an email that's already taken says so, which tells someone that the email has an account.

## API

Every call needs a sign-in except `GET /api/health`, `GET /api/exams` and `/api/auth/*`; signed out, the others answer 401 `{"code":"sign-in-needed"}`. A POST without the `X-XSRF-TOKEN` header is refused with 403 before that check, signed in or not.

| Method and path | What it does |
|---|---|
| `GET /api/health` | Status and number of active questions |
| `GET /api/exams` | All exams with version, retirement note and eligibility |
| `GET /api/exams/{examId}` | One exam with domains, mock exam sets and official sources |
| `GET /api/exams/{examId}/questions?domain=&task=` | Questions for an exam, a domain or a task (no answer keys) |
| `GET /api/exams/{examId}/sets/{setId}/questions` | A mock exam's questions, shuffled |
| `GET /api/exams/{examId}/domains/{domainId}/practice?count=10` | Random questions from one domain (1 to 50) |
| `POST /api/questions/{id}/check` | Body `{"choiceIds":[...]}`. Says if it's right, with the explanation and sources |
| `POST /api/attempts` | Scores a finished exam or practice quiz on the server and saves it to the signed-in account |
| `GET /api/attempts/{id}` | A saved attempt with results per domain and every answer reviewed. 404 if it belongs to someone else |
| `GET /api/attempts?examId=` | Your last 20 attempts, for one exam or, without `examId`, for all |
| `GET /api/auth/me` | Whether you're signed in, your email, and `owner` (which exams in progress this browser may resume). Also sets the `XSRF-TOKEN` cookie |
| `POST /api/auth/sign-up` | Body `{"email","password"}`. Creates the account and signs in (201), 400 for a bad email or password, 409 if the email is taken |
| `POST /api/auth/sign-in` | Body `{"email","password"}`. 200, or 401 "Email or password is wrong." |
| `POST /api/auth/sign-out` | Ends the session (204) |
| `GET /api/exam-day?examId=` | Exam-day checklist and rules, each with its vendor source |

## Changing the database

Tables are created and upgraded by Flyway when the API starts, from the files in `api/src/main/resources/db/migration` (`V1__baseline.sql`, `V2__...`, and so on). Each file runs once; Flyway records what ran in the `flyway_schema_history` table. To change the schema, add a new file with the next number. Never edit one that has already run, or the API will refuse to start.

**Upgrading a database made by the first full-stack build:** back it up before the first start of this version, for example `/usr/local/mysql/bin/mysqldump -u certprep -p certprep > certprep-backup.sql` (use `mysqldump` from your MySQL install). On that first start Flyway finds the old tables without a history table, records them as version 1 and applies the later files. The automated test for this runs on H2 in MySQL mode. On real MySQL it was checked once by hand, on MySQL 8.0.46 on Linux: a database made by the first build upgraded, and its saved attempt still opened. It hasn't been tried on MySQL 8.4 or on a Mac.

Sign-in adds `V6__users_and_attempt_owners.sql`: a `users` table and two empty owner columns on `attempts`. Existing rows are kept as they are. The `guest_key` column is left over from a guest mode that was removed before release; nothing writes it, and a later migration can drop it. The `study-guide-1` branch adds V4 and V5. Flyway won't apply a lower number after a higher one has run, so a database that already ran V6 would refuse to start with V4 and V5 added later. Merge `study-guide-1` first, or renumber its files above V6 before merging it.

## Not in this version

The study guide pages, email checks, password reset and hosting come later. Sign-in is meant for running on your own computer for now (see **Sign-in**).
