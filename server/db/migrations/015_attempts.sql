-- Due tentativi al giorno nei giochi a turni: ognuno resta salvato, e in results va il migliore dei due.
CREATE TABLE attempts_new (
  group_id    TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id     TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day         TEXT NOT NULL,
  -- Primo o secondo tentativo della giornata.
  number      INTEGER NOT NULL DEFAULT 1 CHECK (number >= 1),
  -- JSON: un elemento per ogni turno iniziato, con quando è iniziato e la mossa, se è arrivata.
  rounds      TEXT NOT NULL DEFAULT '[]',
  created_at  INTEGER NOT NULL,
  -- Vuoti finché il tentativo è in corso.
  finished_at INTEGER,
  score       INTEGER,
  accuracy    INTEGER,
  forfeit     INTEGER NOT NULL DEFAULT 0 CHECK (forfeit IN (0, 1)),
  PRIMARY KEY (group_id, day, user_id, number)
) STRICT, WITHOUT ROWID;

INSERT INTO attempts_new (group_id, user_id, day, number, rounds, created_at, finished_at, score, accuracy, forfeit)
SELECT a.group_id, a.user_id, a.day, 1, a.rounds, a.created_at, r.created_at, r.score, r.accuracy, coalesce(r.forfeit, 0)
FROM attempts a LEFT JOIN results r ON r.group_id = a.group_id AND r.day = a.day AND r.user_id = a.user_id;

DROP TABLE attempts;
ALTER TABLE attempts_new RENAME TO attempts;

-- Da quale tentativo viene il risultato: dice con quali dati è stata giocata la mossa.
ALTER TABLE results ADD COLUMN attempt INTEGER NOT NULL DEFAULT 1;

-- La seconda partita del giorno, uguale per tutti come la prima. Nasce quando qualcuno la comincia.
ALTER TABLE challenges ADD COLUMN second_data TEXT CHECK (second_data IS NULL OR json_valid(second_data));
ALTER TABLE challenges ADD COLUMN second_best INTEGER;

-- Quando hanno giocato tutti almeno una volta. closed_at invece arriva quando nessuno ha più tentativi.
ALTER TABLE challenges ADD COLUMN full_at INTEGER;
UPDATE challenges SET full_at = closed_at;

-- La prova del gioco del giorno: una sola per persona, in ogni gruppo.
CREATE TABLE practices (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  game_id    TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, day, user_id, game_id)
) STRICT, WITHOUT ROWID;
