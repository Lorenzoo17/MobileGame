import type { Database } from '../db/database.ts'

/** Codici di accesso mandati via email. Riceve solo hash, mai il codice in chiaro. */
export function createLoginCodeDao(db: Database) {
  const cancelPrevious = db.prepare('UPDATE login_codes SET expires_at = 0 WHERE email = ?')
  const insert = db.prepare('INSERT INTO login_codes (email, code_hash, expires_at, created_at) VALUES (?, ?, ?, ?)')
  const removeByHash = db.prepare('DELETE FROM login_codes WHERE email = ? AND code_hash = ?')
  const removeOld = db.prepare('DELETE FROM login_codes WHERE created_at < ?')
  const recent = db.prepare('SELECT count(*) AS sent, max(created_at) AS last FROM login_codes WHERE email = ?')
  const countAttempt = db.prepare('UPDATE login_codes SET attempts = attempts + 1 WHERE email = ? AND expires_at > ?')
  const use = db.prepare(
    'DELETE FROM login_codes WHERE email = ? AND code_hash = ? AND expires_at > ? AND attempts <= ?',
  )

  return {
    /** Vale solo l'ultimo codice mandato. */
    insert(email: string, codeHash: string, expiresAt: number, now: number) {
      cancelPrevious.run(email)
      insert.run(email, codeHash, expiresAt, now)
    },
    delete(email: string, codeHash: string) {
      removeByHash.run(email, codeHash)
    },
    deleteOlderThan(time: number) {
      removeOld.run(time)
    },
    recentFor(email: string) {
      return recent.get(email) as { sent: number; last: number | null }
    },
    /**
     * Vero se il codice era giusto; in quel caso sparisce: non è più riutilizzabile
     * e non conta nei limiti di invio, così chi esce può rientrare subito.
     */
    consume(email: string, codeHash: string, now: number, maxAttempts: number): boolean {
      countAttempt.run(email, now)
      return use.run(email, codeHash, now, maxAttempts).changes === 1
    },
  }
}
