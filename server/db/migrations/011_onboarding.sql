-- Quando la persona ha finito (o saltato) le schermate di benvenuto: si mostrano una volta sola, su qualsiasi telefono.
ALTER TABLE users ADD COLUMN onboarded_at INTEGER;
