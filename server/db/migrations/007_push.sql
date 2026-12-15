-- I solleciti sono stati tolti.
DROP TABLE nudges;

-- I telefoni (o browser) che ricevono le notifiche. L'indirizzo e le chiavi li dà il browser.
CREATE TABLE push_devices (
  endpoint   TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT, WITHOUT ROWID;
CREATE INDEX push_devices_by_user ON push_devices(user_id, created_at);

-- Orari silenziosi in minuti dalla mezzanotte, nel fuso del telefono. NULL = nessuno. Di base 22:00–8:00.
ALTER TABLE users ADD COLUMN time_zone TEXT;
ALTER TABLE users ADD COLUMN quiet_from INTEGER DEFAULT 1320;
ALTER TABLE users ADD COLUMN quiet_to INTEGER DEFAULT 480;

-- Preferenze per gruppo: avviso quando si apre la sfida e promemoria prima che si chiuda.
ALTER TABLE group_members ADD COLUMN notify_open INTEGER NOT NULL DEFAULT 1;
ALTER TABLE group_members ADD COLUMN notify_reminder INTEGER NOT NULL DEFAULT 1;

-- Le notifiche già mandate: ognuna parte una volta sola, anche se il server si riavvia.
CREATE TABLE push_sent (
  group_id TEXT NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  day      TEXT NOT NULL,
  user_id  TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind     TEXT NOT NULL CHECK (kind IN ('open', 'reminder')),
  sent_at  INTEGER NOT NULL,
  PRIMARY KEY (group_id, day, user_id, kind)
) STRICT, WITHOUT ROWID;
