-- Il riepilogo del bancone a fine mese, salvato insieme alla classifica finale.
CREATE TABLE season_summaries (
  group_id   TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  season     TEXT NOT NULL,
  challenges INTEGER NOT NULL,
  plays      INTEGER NOT NULL,
  perfect    INTEGER NOT NULL,
  players    INTEGER NOT NULL,
  closed_at  INTEGER NOT NULL,
  PRIMARY KEY (group_id, season)
) STRICT, WITHOUT ROWID;
