CREATE TABLE IF NOT EXISTS carts (
  owner uuid PRIMARY KEY REFERENCES profiles(owner) ON DELETE CASCADE,
  version integer NOT NULL DEFAULT 0,
  restaurant text REFERENCES restaurants(id),
  rules jsonb NOT NULL DEFAULT '{"diets":[],"allergens":[]}'
);
CREATE TABLE IF NOT EXISTS cart_lines (
  owner uuid REFERENCES carts(owner) ON DELETE CASCADE,
  dish text REFERENCES dishes(id),
  quantity integer NOT NULL CHECK(quantity > 0),
  PRIMARY KEY(owner, dish)
);
CREATE TABLE IF NOT EXISTS previews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner uuid NOT NULL REFERENCES carts(owner) ON DELETE CASCADE,
  version integer NOT NULL,
  snapshot jsonb NOT NULL,
  expires timestamptz NOT NULL,
  challenge uuid,
  stage text NOT NULL DEFAULT 'pending' CHECK(stage IN ('pending','second','declined','consumed')),
  UNIQUE(owner,id)
);
CREATE TABLE IF NOT EXISTS orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner uuid NOT NULL,
  preview uuid NOT NULL UNIQUE,
  placed timestamptz NOT NULL,
  cancelled boolean NOT NULL DEFAULT false,
  items jsonb NOT NULL,
  FOREIGN KEY(owner,preview) REFERENCES previews(owner,id)
);
CREATE INDEX IF NOT EXISTS orders_by_owner ON orders(owner,placed DESC);
