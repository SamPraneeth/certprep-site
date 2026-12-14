-- Each saved answer keeps a copy of the question as it was shown: stem, role, the choices with
-- which ones were right, explanation, label and sources (JSON). Results read this copy, so later
-- content edits don't change an old result. Answers saved before V3 have no copy (NULL) and are
-- shown from the current content, as before.
ALTER TABLE attempt_answers ADD COLUMN snapshot MEDIUMTEXT NULL;
