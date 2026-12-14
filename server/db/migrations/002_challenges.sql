-- La sfida del giorno, uguale per tutto il gruppo. Salvarla la rende stabile e rivedibile nei giorni dopo.
CREATE TABLE challenges (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  game_id    TEXT NOT NULL,
  data       TEXT NOT NULL CHECK (json_valid(data)),
  created_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, day)
) STRICT, WITHOUT ROWID;

-- La mossa giocata, per rivederla nel confronto. Vuota nei vecchi dati di prova.
ALTER TABLE results ADD COLUMN move TEXT CHECK (move IS NULL OR json_valid(move));
