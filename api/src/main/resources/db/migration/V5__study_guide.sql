-- The study guide: knowledge base articles and worked examples, one set per exam domain.
-- Filled from content/articles.json and content/examples.json by the content loader. An article or
-- example taken out of the content is marked active = FALSE, never deleted.
-- status is the content's own review status (draft, reviewed, checked); the web app shows it as a label.

CREATE TABLE articles (
  id           VARCHAR(60)  NOT NULL PRIMARY KEY,
  exam_id      VARCHAR(40)  NOT NULL,
  domain_id    VARCHAR(10)  NOT NULL,
  title        VARCHAR(300) NOT NULL,
  minutes      INT          NOT NULL,
  status       VARCHAR(30)  NOT NULL,
  reviewed_on  DATE         NULL,
  summary      TEXT         NOT NULL,
  sort_order   INT          NOT NULL,
  active       BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_articles_domain FOREIGN KEY (exam_id, domain_id) REFERENCES exam_domains (exam_id, id)
);

-- The exam guide tasks an article covers.
CREATE TABLE article_tasks (
  article_id  VARCHAR(60) NOT NULL,
  sort_order  INT         NOT NULL,
  exam_id     VARCHAR(40) NOT NULL,
  task_id     VARCHAR(10) NOT NULL,
  PRIMARY KEY (article_id, sort_order),
  CONSTRAINT fk_article_tasks_article FOREIGN KEY (article_id) REFERENCES articles (id),
  CONSTRAINT fk_article_tasks_task FOREIGN KEY (exam_id, task_id) REFERENCES exam_tasks (exam_id, id)
);

CREATE TABLE article_sections (
  article_id  VARCHAR(60)  NOT NULL,
  sort_order  INT          NOT NULL,
  heading     VARCHAR(300) NOT NULL,
  PRIMARY KEY (article_id, sort_order),
  CONSTRAINT fk_article_sections_article FOREIGN KEY (article_id) REFERENCES articles (id)
);

-- kind: paragraph or bullet. A section shows its paragraphs, then its bullet list.
CREATE TABLE article_section_items (
  article_id     VARCHAR(60) NOT NULL,
  section_order  INT         NOT NULL,
  sort_order     INT         NOT NULL,
  kind           VARCHAR(20) NOT NULL,
  body           TEXT        NOT NULL,
  PRIMARY KEY (article_id, section_order, sort_order),
  CONSTRAINT fk_article_items_section FOREIGN KEY (article_id, section_order)
    REFERENCES article_sections (article_id, sort_order)
);

CREATE TABLE article_sources (
  article_id  VARCHAR(60) NOT NULL,
  sort_order  INT         NOT NULL,
  source_id   BIGINT      NOT NULL,
  PRIMARY KEY (article_id, sort_order),
  CONSTRAINT fk_article_sources_article FOREIGN KEY (article_id) REFERENCES articles (id),
  CONSTRAINT fk_article_sources_source FOREIGN KEY (source_id) REFERENCES sources (id)
);

-- A worked example: a weak approach, a better one, and why.
CREATE TABLE worked_examples (
  id           VARCHAR(60)  NOT NULL PRIMARY KEY,
  exam_id      VARCHAR(40)  NOT NULL,
  domain_id    VARCHAR(10)  NOT NULL,
  task_id      VARCHAR(10)  NULL,
  title        VARCHAR(300) NOT NULL,
  status       VARCHAR(30)  NOT NULL,
  situation    TEXT         NOT NULL,
  weak_text    TEXT         NOT NULL,
  better_text  TEXT         NOT NULL,
  why          TEXT         NOT NULL,
  sort_order   INT          NOT NULL,
  active       BOOLEAN      NOT NULL DEFAULT TRUE,
  CONSTRAINT fk_examples_domain FOREIGN KEY (exam_id, domain_id) REFERENCES exam_domains (exam_id, id),
  CONSTRAINT fk_examples_task FOREIGN KEY (exam_id, task_id) REFERENCES exam_tasks (exam_id, id)
);
