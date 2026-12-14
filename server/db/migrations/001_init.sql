CREATE TABLE users (
  id           TEXT PRIMARY KEY,
  username     TEXT NOT NULL COLLATE NOCASE UNIQUE,
  avatar_shape TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  created_at   INTEGER NOT NULL
) STRICT;

-- Nei token salviamo solo l'hash: chi legge il database non può impersonare nessuno.
CREATE TABLE sessions (
  token_hash TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL
) STRICT;
CREATE INDEX sessions_by_user ON sessions(user_id);
CREATE INDEX sessions_by_expiry ON sessions(expires_at);

-- Telefoni da cui un utente può rientrare con il solo nome.
CREATE TABLE trusted_devices (
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_hash TEXT NOT NULL,
  created_at  INTEGER NOT NULL,
  PRIMARY KEY (user_id, device_hash)
) STRICT, WITHOUT ROWID;

-- Codice monouso per collegare un altro telefono.
CREATE TABLE device_codes (
  user_id    TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  code_hash  TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0
) STRICT;

CREATE TABLE groups (
  id         TEXT PRIMARY KEY,
  name       TEXT NOT NULL,
  color      TEXT NOT NULL,
  time_zone  TEXT NOT NULL,
  owner_id   TEXT NOT NULL REFERENCES users(id),
  created_at INTEGER NOT NULL
) STRICT;

CREATE TABLE group_members (
  group_id  TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX group_members_by_user ON group_members(user_id);

CREATE TABLE invites (
  group_id   TEXT PRIMARY KEY REFERENCES groups(id) ON DELETE CASCADE,
  code       TEXT NOT NULL UNIQUE,
  expires_at INTEGER NOT NULL
) STRICT;

-- Un solo risultato per persona, gruppo e giorno: lo garantisce la chiave primaria.
CREATE TABLE results (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  game_id    TEXT NOT NULL,
  score      INTEGER NOT NULL CHECK (score >= 0),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, day, user_id)
) STRICT, WITHOUT ROWID;
