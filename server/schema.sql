-- MovaFlip licence server (Cloudflare D1). Apply with:
--   npx wrangler d1 execute movaflip --remote --file server/schema.sql
CREATE TABLE IF NOT EXISTS licenses (
  key TEXT PRIMARY KEY,            -- MOVA-XXXX-XXXX-XXXX-XXXX, what the person types
  plan TEXT NOT NULL,              -- pro | gift | owner
  name TEXT NOT NULL DEFAULT '',   -- shown in the app: "Олена", "Подарунок від автора"
  email TEXT NOT NULL DEFAULT '',
  devices INTEGER NOT NULL DEFAULT 3,
  expires INTEGER,                 -- ms since epoch; NULL = forever
  revoked INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT '', -- admin | paddle:<transaction> | paddle-sub:<subscription>
  created INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS licenses_source ON licenses(source);
CREATE TABLE IF NOT EXISTS activations (
  key TEXT NOT NULL,
  device TEXT NOT NULL,            -- salted hash, not the raw machine id
  seen INTEGER NOT NULL,
  PRIMARY KEY (key, device)
);
CREATE TABLE IF NOT EXISTS usage (
  key TEXT NOT NULL,
  day TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  chars INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key, day)
);
