-- A set can name its questions one by one, as well as (or instead of) taking whole pools.
-- Full exam 1 uses this to follow the exam guide's domain weights (see content/sets.json).
CREATE TABLE question_set_questions (
  exam_id      VARCHAR(40) NOT NULL,
  set_id       VARCHAR(30) NOT NULL,
  sort_order   INT         NOT NULL,
  question_id  VARCHAR(60) NOT NULL,
  PRIMARY KEY (exam_id, set_id, sort_order),
  CONSTRAINT fk_set_questions_set FOREIGN KEY (exam_id, set_id) REFERENCES question_sets (exam_id, id),
  CONSTRAINT fk_set_questions_question FOREIGN KEY (question_id) REFERENCES questions (id)
);
