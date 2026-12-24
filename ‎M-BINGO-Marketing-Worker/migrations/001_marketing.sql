-- Separate tables only. This migration does not alter M-BINGO game/wallet tables.
CREATE TABLE IF NOT EXISTS marketing_settings (
  setting_key TEXT PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO marketing_settings(setting_key, setting_value)
VALUES ('enabled', 'false')
ON CONFLICT (setting_key) DO NOTHING;

CREATE TABLE IF NOT EXISTS marketing_destinations (
  id BIGSERIAL PRIMARY KEY,
  telegram_peer_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  destination_type TEXT NOT NULL CHECK (destination_type IN ('group','supergroup','channel')),
  username TEXT,
  discovered_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  approved BOOLEAN NOT NULL DEFAULT FALSE,
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  notes TEXT,
  approved_at TIMESTAMPTZ,
  last_posted_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS marketing_posts (
  id BIGSERIAL PRIMARY KEY,
  destination_id BIGINT REFERENCES marketing_destinations(id) ON DELETE SET NULL,
  telegram_peer_id TEXT NOT NULL,
  content TEXT NOT NULL,
  content_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('sent','failed','skipped')),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS marketing_posts_created_idx ON marketing_posts(created_at);
CREATE INDEX IF NOT EXISTS marketing_posts_destination_idx ON marketing_posts(destination_id, created_at DESC);
