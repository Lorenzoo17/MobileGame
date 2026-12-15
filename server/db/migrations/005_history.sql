-- Chi esce resta nello storico: la riga non si cancella, prende la data di uscita.
-- "blocked" impedisce di rientrare, anche con un invito ricevuto prima.
CREATE TABLE members_new (
  group_id  TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id   TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name      TEXT NOT NULL,
  name_key  TEXT NOT NULL, -- il nome senza differenze di maiuscole: unico fra chi è nel gruppo
  joined_at INTEGER NOT NULL,
  left_at   INTEGER,       -- NULL finché la persona è nel gruppo
  blocked   INTEGER NOT NULL DEFAULT 0 CHECK (blocked IN (0, 1)),
  PRIMARY KEY (group_id, user_id)
) STRICT, WITHOUT ROWID;
INSERT INTO members_new (group_id, user_id, name, name_key, joined_at)
  SELECT group_id, user_id, name, name_key, joined_at FROM group_members;
DROP TABLE group_members;
ALTER TABLE members_new RENAME TO group_members;
CREATE UNIQUE INDEX group_members_name ON group_members(group_id, name_key) WHERE left_at IS NULL;
CREATE INDEX group_members_by_user ON group_members(user_id) WHERE left_at IS NULL;

-- Ogni sfida ha un suo ID e ricorda con quale versione delle regole è nata.
-- closed_at: quando hanno giocato tutti. Chi entra dopo non la riapre.
ALTER TABLE challenges ADD COLUMN id TEXT;
ALTER TABLE challenges ADD COLUMN rules_version INTEGER NOT NULL DEFAULT 1;
ALTER TABLE challenges ADD COLUMN closed_at INTEGER;
UPDATE challenges SET id = lower(hex(randomblob(16)));
CREATE UNIQUE INDEX challenges_by_id ON challenges(id);

-- La classifica di una stagione finita, salvata così com'era alla chiusura.
-- Nome e avatar sono copiati: il podio non cambia se qualcuno esce o si rinomina.
CREATE TABLE season_standings (
  group_id     TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  season       TEXT NOT NULL, -- AAAA-MM
  user_id      TEXT NOT NULL,
  name         TEXT NOT NULL,
  avatar_shape TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  position     INTEGER NOT NULL,
  points       INTEGER NOT NULL,
  days_played  INTEGER NOT NULL,
  closed_at    INTEGER NOT NULL,
  PRIMARY KEY (group_id, season, user_id)
) STRICT, WITHOUT ROWID;
