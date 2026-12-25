CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE,
  verifier text,
  CHECK ((email IS NULL) = (verifier IS NULL))
);
CREATE TABLE IF NOT EXISTS sessions (
  digest text PRIMARY KEY,
  owner uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires timestamptz NOT NULL
);
CREATE TABLE IF NOT EXISTS profiles (
  owner uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  city text NOT NULL, address text NOT NULL,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lng double precision NOT NULL CHECK (lng BETWEEN -180 AND 180),
  diet text NOT NULL, allergens text[] NOT NULL, unsupported text[] NOT NULL,
  budget integer NOT NULL CHECK (budget > 0)
);
CREATE TABLE IF NOT EXISTS credentials (
  owner uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  digest text UNIQUE NOT NULL,
  sealed text
);
