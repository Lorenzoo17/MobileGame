-- Giochi a turni con il tempo (per primo La fetta perfetta). Ogni turno si salva sul server appena
-- finisce e il tempo lo conta il server: ricaricare la pagina o uscire non permette di rifare un turno.
-- La partita è finita quando c'è il risultato in results.
CREATE TABLE attempts (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day        TEXT NOT NULL,
  -- JSON: un elemento per ogni turno iniziato, con quando è iniziato e la mossa, se è arrivata.
  rounds     TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  PRIMARY KEY (group_id, day, user_id)
) STRICT, WITHOUT ROWID;

-- Chi abbandona una partita a turni perde la sfida: il risultato resta, ma vale zero punti.
ALTER TABLE results ADD COLUMN forfeit INTEGER NOT NULL DEFAULT 0 CHECK (forfeit IN (0, 1));
