-- Sign-in: accounts, and who owns each attempt.
-- (V4 and V5 are taken by the study-guide-1 branch, so this is V6.)
-- password_hash is a {bcrypt} hash, never the password. Emails are stored trimmed and lower-cased, and
-- compared byte for byte (utf8mb4_bin), so jose@ and josé@ are different accounts whatever the database's
-- default collation is (the README's utf8mb4_0900_ai_ci would treat them as one).
CREATE TABLE users (
  id             BIGINT       NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email          VARCHAR(254) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NOT NULL,
  password_hash  VARCHAR(100) NOT NULL,
  created_at     TIMESTAMP    NOT NULL,
  CONSTRAINT uq_users_email UNIQUE (email)
);

-- An attempt belongs to an account (user_id) or to a guest browser (guest_key = SHA-256 hex of the
-- random token in that browser's certprep_guest cookie; the token itself is never stored).
-- Attempts saved before V6 have neither and can still be opened by their address.
ALTER TABLE attempts ADD COLUMN user_id BIGINT NULL;
ALTER TABLE attempts ADD COLUMN guest_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL;
ALTER TABLE attempts ADD CONSTRAINT fk_attempts_user FOREIGN KEY (user_id) REFERENCES users (id);
CREATE INDEX idx_attempts_user ON attempts (user_id, id);
CREATE INDEX idx_attempts_guest ON attempts (guest_key, id);
