-- Certification prep database (MySQL 8.4), migration V1: the baseline schema.
-- This is the schema the first full-stack build created with schema.sql. Flyway runs it once;
-- the IF NOT EXISTS clauses also let it run over a database that build already created.
-- Never edit this file: later changes go in V2, V3 and so on.
-- Content tables are filled from ../content/*.json by the content loader.
-- Questions and answer choices are never deleted: a question dropped from the content
-- is marked active = FALSE so saved attempts still point at it.

CREATE TABLE IF NOT EXISTS exams (
  id                      VARCHAR(40)  NOT NULL PRIMARY KEY,
  vendor                  VARCHAR(100) NOT NULL,
  name                    VARCHAR(200) NOT NULL,
  short_name              VARCHAR(100) NOT NULL,
  code                    VARCHAR(40)  NOT NULL,
  version                 VARCHAR(100) NOT NULL,
  effective_on            DATE         NULL,
  retires_on              DATE         NULL,
  retires_note            TEXT         NULL,
  level_name              VARCHAR(60)  NULL,
  minutes                 INT          NOT NULL,
  question_count          INT          NULL,
  scored_count            INT          NULL,
  question_count_note     VARCHAR(300) NULL,
  passing                 VARCHAR(300) NULL,
  price                   VARCHAR(60)  NULL,
  delivery                VARCHAR(300) NULL,
  question_types          TEXT         NULL,
  eligibility             TEXT         NULL,
  eligibility_url         VARCHAR(500) NULL,
  eligibility_checked_on  DATE         NULL,
  not_eligible_text       TEXT         NULL,
  not_eligible_label      VARCHAR(200) NULL,
  not_eligible_url        VARCHAR(500) NULL,
  facts_checked_on        DATE         NULL,
  active                  BOOLEAN      NOT NULL DEFAULT TRUE,
  sort_order              INT          NOT NULL
);

-- One row per distinct reference (official page, exam guide section, vendor policy).
CREATE TABLE IF NOT EXISTS sources (
  id     BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  label  VARCHAR(500) NOT NULL,
  url    VARCHAR(500) NULL,
  site   VARCHAR(200) NULL
);

-- role: reference, eligibility, not-eligible, question-count, minutes
CREATE TABLE IF NOT EXISTS exam_sources (
  exam_id     VARCHAR(40) NOT NULL,
  role        VARCHAR(30) NOT NULL,
  sort_order  INT         NOT NULL,
  source_id   BIGINT      NOT NULL,
  checked_on  DATE        NULL,
  PRIMARY KEY (exam_id, role, sort_order),
  CONSTRAINT fk_exam_sources_exam FOREIGN KEY (exam_id) REFERENCES exams (id),
  CONSTRAINT fk_exam_sources_source FOREIGN KEY (source_id) REFERENCES sources (id)
);

CREATE TABLE IF NOT EXISTS exam_domains (
  exam_id     VARCHAR(40)  NOT NULL,
  id          VARCHAR(10)  NOT NULL,
  name        VARCHAR(200) NOT NULL,
  weight      INT          NULL,
  sort_order  INT          NOT NULL,
  PRIMARY KEY (exam_id, id),
  CONSTRAINT fk_domains_exam FOREIGN KEY (exam_id) REFERENCES exams (id)
);

CREATE TABLE IF NOT EXISTS exam_tasks (
  exam_id     VARCHAR(40)  NOT NULL,
  id          VARCHAR(10)  NOT NULL,
  domain_id   VARCHAR(10)  NOT NULL,
  name        VARCHAR(200) NOT NULL,
  sort_order  INT          NOT NULL,
  PRIMARY KEY (exam_id, id),
  CONSTRAINT fk_tasks_domain FOREIGN KEY (exam_id, domain_id) REFERENCES exam_domains (exam_id, id)
);

-- The label every question carries. sourced = answer backed by a linked official page,
-- ai-generated = written to follow the official exam guide, not yet backed by an official source.
CREATE TABLE IF NOT EXISTS labels (
  id                VARCHAR(30)  NOT NULL PRIMARY KEY,
  title             VARCHAR(200) NOT NULL,
  description       VARCHAR(400) NOT NULL,
  evidence_heading  VARCHAR(40)  NOT NULL
);

-- kind: full, test, warmup. A set is made of one or more question pools (t1, easy, sample...).
CREATE TABLE IF NOT EXISTS question_sets (
  exam_id      VARCHAR(40)  NOT NULL,
  id           VARCHAR(30)  NOT NULL,
  kind         VARCHAR(20)  NOT NULL,
  name         VARCHAR(100) NOT NULL,
  minutes      INT          NOT NULL,
  description  TEXT         NULL,
  sort_order   INT          NOT NULL,
  active       BOOLEAN      NOT NULL DEFAULT TRUE,
  PRIMARY KEY (exam_id, id),
  CONSTRAINT fk_sets_exam FOREIGN KEY (exam_id) REFERENCES exams (id)
);

CREATE TABLE IF NOT EXISTS question_set_pools (
  exam_id     VARCHAR(40) NOT NULL,
  set_id      VARCHAR(30) NOT NULL,
  sort_order  INT         NOT NULL,
  pool        VARCHAR(30) NOT NULL,
  PRIMARY KEY (exam_id, set_id, sort_order),
  CONSTRAINT fk_pools_set FOREIGN KEY (exam_id, set_id) REFERENCES question_sets (exam_id, id)
);

CREATE TABLE IF NOT EXISTS questions (
  id             VARCHAR(60)  NOT NULL PRIMARY KEY,
  exam_id        VARCHAR(40)  NOT NULL,
  exam_version   VARCHAR(100) NOT NULL,
  pool           VARCHAR(30)  NOT NULL,
  domain_id      VARCHAR(10)  NOT NULL,
  task_id        VARCHAR(10)  NULL,
  stem           TEXT         NOT NULL,
  role_title     VARCHAR(200) NULL,
  role_text      TEXT         NULL,
  explanation    TEXT         NOT NULL,
  label_id       VARCHAR(30)  NOT NULL,
  origin         TEXT         NULL,
  checked_by     VARCHAR(200) NULL,
  checked_on     DATE         NULL,
  review_result  VARCHAR(60)  NULL,
  review_note    TEXT         NULL,
  sort_order     INT          NOT NULL,
  active         BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_questions_domain FOREIGN KEY (exam_id, domain_id) REFERENCES exam_domains (exam_id, id),
  CONSTRAINT fk_questions_label FOREIGN KEY (label_id) REFERENCES labels (id)
);

-- id is a hash of the question id and the choice text, so it stays the same when the
-- content is loaded again and tells the browser nothing about which choice is right.
CREATE TABLE IF NOT EXISTS choices (
  id           CHAR(16)    NOT NULL PRIMARY KEY,
  question_id  VARCHAR(60) NOT NULL,
  body         TEXT        NOT NULL,
  is_correct   BOOLEAN     NOT NULL,
  sort_order   INT         NOT NULL,
  active       BOOLEAN     NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_choices_question FOREIGN KEY (question_id) REFERENCES questions (id)
);

-- role: source (where the question comes from in the exam guide) or evidence (official pages).
CREATE TABLE IF NOT EXISTS question_sources (
  question_id  VARCHAR(60) NOT NULL,
  role         VARCHAR(20) NOT NULL,
  sort_order   INT         NOT NULL,
  source_id    BIGINT      NOT NULL,
  PRIMARY KEY (question_id, role, sort_order),
  CONSTRAINT fk_qsources_question FOREIGN KEY (question_id) REFERENCES questions (id),
  CONSTRAINT fk_qsources_source FOREIGN KEY (source_id) REFERENCES sources (id)
);

-- mode: exam (a timed set) or practice (one domain).
CREATE TABLE IF NOT EXISTS attempts (
  id            BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  exam_id       VARCHAR(40)  NOT NULL,
  exam_version  VARCHAR(100) NOT NULL,
  mode          VARCHAR(20)  NOT NULL,
  set_id        VARCHAR(30)  NULL,
  domain_id     VARCHAR(10)  NULL,
  correct       INT          NOT NULL,
  total         INT          NOT NULL,
  seconds       INT          NOT NULL,
  time_up       BOOLEAN      NOT NULL,
  finished_at   TIMESTAMP    NOT NULL,
  CONSTRAINT fk_attempts_exam FOREIGN KEY (exam_id) REFERENCES exams (id)
);

CREATE TABLE IF NOT EXISTS attempt_domains (
  attempt_id  BIGINT      NOT NULL,
  domain_id   VARCHAR(10) NOT NULL,
  correct     INT         NOT NULL,
  total       INT         NOT NULL,
  PRIMARY KEY (attempt_id, domain_id),
  CONSTRAINT fk_attempt_domains_attempt FOREIGN KEY (attempt_id) REFERENCES attempts (id)
);

CREATE TABLE IF NOT EXISTS attempt_answers (
  attempt_id   BIGINT      NOT NULL,
  question_id  VARCHAR(60) NOT NULL,
  sort_order   INT         NOT NULL,
  is_correct   BOOLEAN     NOT NULL,
  flagged      BOOLEAN     NOT NULL,
  PRIMARY KEY (attempt_id, question_id),
  CONSTRAINT fk_answers_attempt FOREIGN KEY (attempt_id) REFERENCES attempts (id),
  CONSTRAINT fk_answers_question FOREIGN KEY (question_id) REFERENCES questions (id)
);

CREATE TABLE IF NOT EXISTS attempt_answer_choices (
  attempt_id   BIGINT      NOT NULL,
  question_id  VARCHAR(60) NOT NULL,
  choice_id    CHAR(16)    NOT NULL,
  PRIMARY KEY (attempt_id, question_id, choice_id),
  CONSTRAINT fk_answer_choices_answer FOREIGN KEY (attempt_id, question_id) REFERENCES attempt_answers (attempt_id, question_id),
  CONSTRAINT fk_answer_choices_choice FOREIGN KEY (choice_id) REFERENCES choices (id)
);

-- Exam-day checklist (kind = checklist), things that can end an online exam (kind = end-rule)
-- and what to do if something goes wrong (kind = if-it-happens). Reloaded in full each time.
CREATE TABLE IF NOT EXISTS exam_day_items (
  id            INT          NOT NULL PRIMARY KEY,
  kind          VARCHAR(20)  NOT NULL,
  section_name  VARCHAR(100) NULL,
  title         VARCHAR(300) NULL,
  body          TEXT         NOT NULL,
  checked_on    DATE         NULL,
  sort_order    INT          NOT NULL
);

CREATE TABLE IF NOT EXISTS exam_day_item_exams (
  item_id  INT         NOT NULL,
  exam_id  VARCHAR(40) NOT NULL,
  PRIMARY KEY (item_id, exam_id),
  CONSTRAINT fk_day_exams_item FOREIGN KEY (item_id) REFERENCES exam_day_items (id),
  CONSTRAINT fk_day_exams_exam FOREIGN KEY (exam_id) REFERENCES exams (id)
);

CREATE TABLE IF NOT EXISTS exam_day_item_sources (
  item_id     INT    NOT NULL,
  sort_order  INT    NOT NULL,
  source_id   BIGINT NOT NULL,
  PRIMARY KEY (item_id, sort_order),
  CONSTRAINT fk_day_sources_item FOREIGN KEY (item_id) REFERENCES exam_day_items (id),
  CONSTRAINT fk_day_sources_source FOREIGN KEY (source_id) REFERENCES sources (id)
);
