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
- Answer keys never leave the API until a question is checked or an exam is submitted. Scoring happens on the server.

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
10. To run the tests (the API tests need no MySQL):
    ```sh
    cd ~/cert_prep_site/api && ./mvnw test
    cd ~/cert_prep_site/web && npm test
    ```
    With the API still running, `cd ~/cert_prep_site/web && npm run test:live` checks the web app against your real database.

To stop: press Control-C in both Terminal windows. The API only answers on this computer (localhost), since there is no sign-in yet.

If you use Homebrew instead: `brew install openjdk@21 node@24 mysql@8.4`, then `brew services start mysql@8.4`. These three are installed off the PATH, so follow the "add to your PATH" lines that `brew info openjdk@21`, `brew info node@24` and `brew info mysql@8.4` print. Homebrew's MySQL has no root password at first, so step 4 is `mysql -u root`.

### If something goes wrong

- **Access denied for user 'certprep'@'localhost'**: the password in `api/local.properties` doesn't match step 4.
- **Public Key Retrieval is not allowed**: add the second line shown in `api/local.properties.example` to `api/local.properties`.
- **Port 8080 or 4200 already in use**: another program is using it. Close it, or for the API add `server.port=8081` to `api/local.properties` and change the port in `web/proxy.conf.json` to match.
- **The web page says it couldn't reach the API**: the API window from step 6 has stopped. Start it again.

## API

| Method and path | What it does |
|---|---|
| `GET /api/health` | Status and number of active questions |
| `GET /api/exams` | All exams with version, retirement note and eligibility |
| `GET /api/exams/{examId}` | One exam with domains, mock exam sets and official sources |
| `GET /api/exams/{examId}/questions?domain=&task=` | Questions for an exam, a domain or a task (no answer keys) |
| `GET /api/exams/{examId}/sets/{setId}/questions` | A mock exam's questions, shuffled |
| `GET /api/exams/{examId}/domains/{domainId}/practice?count=10` | Random questions from one domain (1 to 50) |
| `POST /api/questions/{id}/check` | Body `{"choiceIds":[...]}`. Says if it's right, with the explanation and sources |
| `POST /api/attempts` | Scores a finished exam or practice quiz on the server and saves it |
| `GET /api/attempts/{id}` | A saved attempt with results per domain and every answer reviewed |
| `GET /api/attempts?examId=` | The last 20 attempts for an exam |
| `GET /api/exam-day?examId=` | Exam-day checklist and rules, each with its vendor source |

## Not in this version

Sign-in, accounts and the study guide pages are not part of this version. Attempts are saved without a user. Hosting comes later.
