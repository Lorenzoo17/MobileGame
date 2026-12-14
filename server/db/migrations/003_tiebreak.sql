-- Spareggio a parità di punteggio: vince il valore più alto. Nel Traghetto è il carburante avanzato.
ALTER TABLE results ADD COLUMN tiebreak INTEGER NOT NULL DEFAULT 0;

-- Le partite già giocate lo ricavano dalla rotta e dalla mappa salvate.
UPDATE results
SET tiebreak = coalesce((
  SELECT c.data ->> '$.fuel' - sum(link.value ->> '$.cost')
  FROM challenges c
  JOIN json_each(results.move, '$.route') AS here
  JOIN json_each(results.move, '$.route') AS next ON next.key = here.key + 1
  JOIN json_each(c.data, '$.links') AS link
    ON link.value ->> '$.from' = here.value AND link.value ->> '$.to' = next.value
  WHERE c.group_id = results.group_id AND c.day = results.day
), 0)
WHERE move IS NOT NULL;
