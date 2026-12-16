-- La precisione la decide ogni gioco e si salva con il risultato.
-- Le partite giocate prima la ricevono all'avvio del server (services/backfill.ts).
ALTER TABLE results ADD COLUMN accuracy INTEGER;
