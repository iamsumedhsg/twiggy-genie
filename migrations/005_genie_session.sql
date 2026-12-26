-- Existing account-wide history has no provable login and stays out of new conversations.
ALTER TABLE genie_turns ADD COLUMN IF NOT EXISTS login_digest text
  REFERENCES sessions(digest) ON DELETE CASCADE;
CREATE INDEX IF NOT EXISTS genie_login_recent ON genie_turns(owner, login_digest, seq DESC);
