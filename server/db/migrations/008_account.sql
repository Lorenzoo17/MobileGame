-- Un account eliminato resta solo come nome "Ex giocatore" nello storico degli amici: niente email né accessi.
ALTER TABLE users ADD COLUMN deleted_at INTEGER;
