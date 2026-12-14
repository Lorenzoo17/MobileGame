-- Si entra con un codice via email, e il nome appartiene al gruppo invece che all'account.
-- Gli account di prima non avevano un'email, quindi non si possono convertire: si riparte da zero.
DELETE FROM groups; -- porta con sé membri, inviti, sfide e risultati
DELETE FROM sessions;
DELETE FROM users;
DROP TABLE trusted_devices;
DROP TABLE device_codes;
DROP TABLE group_members;
DROP TABLE users;

CREATE TABLE users (
  id           TEXT PRIMARY KEY,
  email        TEXT NOT NULL UNIQUE, -- sempre in minuscolo
  avatar_shape TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  created_at   INTEGER NOT NULL
) STRICT;

CREATE TABLE login_codes (
  id         INTEGER PRIMARY KEY,
  email      TEXT NOT NULL,
  code_hash  TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  attempts   INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX login_codes_by_email ON login_codes(email);

CREATE TABLE group_members (
  group_id  TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  name_key  TEXT NOT NULL, -- il nome senza differenze di maiuscole: nel gruppo è unico
  joined_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, user_id),
  UNIQUE (group_id, name_key)
) STRICT, WITHOUT ROWID;
CREATE INDEX group_members_by_user ON group_members(user_id);
