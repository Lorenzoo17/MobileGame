-- Il massimo di ogni sfida, salvato quando nasce: la precisione si calcola senza rileggere i dati della sfida.
-- Le sfide nate prima di questa versione lo ricevono all'avvio del server (fillMissingBestScores).
ALTER TABLE challenges ADD COLUMN best_score INTEGER;

-- Le partite di una persona, per il profilo.
CREATE INDEX results_by_user ON results(user_id, day);
