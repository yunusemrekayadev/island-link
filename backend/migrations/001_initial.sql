CREATE TABLE IF NOT EXISTS island_players (
  id UUID PRIMARY KEY,
  name STRING NOT NULL CHECK (length(name) BETWEEN 1 AND 24),
  token_digest STRING NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS island_matches (
  id UUID PRIMARY KEY,
  code STRING NOT NULL UNIQUE CHECK (length(code) = 10),
  tide_id UUID NOT NULL REFERENCES island_players(id),
  ember_id UUID REFERENCES island_players(id),
  version INT4 NOT NULL DEFAULT 0 CHECK (version BETWEEN 0 AND 50),
  outcome STRING CHECK (outcome IN ('tide', 'ember', 'draw')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (tide_id <> ember_id),
  CHECK (ember_id IS NOT NULL OR version = 0)
);
CREATE INDEX IF NOT EXISTS island_tide_matches ON island_matches (tide_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS island_ember_matches ON island_matches (ember_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS island_moves (
  match_id UUID NOT NULL REFERENCES island_matches(id) ON DELETE CASCADE,
  version INT4 NOT NULL CHECK (version BETWEEN 1 AND 50),
  actor_id UUID NOT NULL REFERENCES island_players(id),
  command_id UUID NOT NULL,
  action JSONB NOT NULL,
  PRIMARY KEY (match_id, version),
  UNIQUE (match_id, actor_id, command_id)
);
