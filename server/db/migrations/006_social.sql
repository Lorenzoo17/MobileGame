-- Reazioni ai risultati di una giornata: una a testa per ogni risultato, si può cambiare o togliere.
CREATE TABLE reactions (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  to_user    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  from_user  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji      TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, day, to_user, from_user)
) STRICT, WITHOUT ROWID;

-- Solleciti a chi deve ancora giocare: uno al giorno per ogni amico, lo garantisce la chiave.
CREATE TABLE nudges (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  from_user  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  to_user    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, day, from_user, to_user)
) STRICT, WITHOUT ROWID;
CREATE INDEX nudges_by_target ON nudges(group_id, day, to_user);
