-- Whether the site owner has spot-checked a question by hand. Every question starts unchecked.
-- The record is content/owner-checks.json (edit it with tools/owner-check.mjs); the content loader
-- copies it into these columns at start-up, so a change made only in MySQL is undone on the next start.
ALTER TABLE questions ADD COLUMN owner_checked BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE questions ADD COLUMN owner_checked_on DATE NULL;
