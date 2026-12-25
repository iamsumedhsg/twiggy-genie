CREATE TABLE IF NOT EXISTS genie_turns (
  owner uuid REFERENCES profiles(owner) ON DELETE CASCADE,
  id uuid NOT NULL,
  seq bigint GENERATED ALWAYS AS IDENTITY,
  started timestamptz DEFAULT now(),
  request text NOT NULL,
  response jsonb,
  state jsonb,
  PRIMARY KEY(owner,id)
);
CREATE INDEX IF NOT EXISTS genie_recent ON genie_turns(owner,seq DESC);
CREATE TABLE IF NOT EXISTS genie_spend (
  singleton boolean PRIMARY KEY CHECK(singleton),
  micros bigint NOT NULL DEFAULT 0
);
INSERT INTO genie_spend(singleton) VALUES(true) ON CONFLICT DO NOTHING;
