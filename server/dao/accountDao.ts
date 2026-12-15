import type { Database } from '../db/database.ts'

/** Il nome con cui un account eliminato resta nelle classifiche degli altri. */
export const DELETED_NAME = 'Ex giocatore'

export function createAccountDao(db: Database) {
  const statements = [
    // Lo storico degli amici non cambia, ma senza il nome scelto.
    db.prepare(`UPDATE group_members SET name = '${DELETED_NAME}', name_key = lower('${DELETED_NAME}') WHERE user_id = :u`),
    db.prepare(`UPDATE season_standings SET name = '${DELETED_NAME}' WHERE user_id = :u`),
    db.prepare('DELETE FROM reactions WHERE from_user = :u OR to_user = :u'),
    db.prepare('DELETE FROM sessions WHERE user_id = :u'),
    db.prepare('DELETE FROM push_devices WHERE user_id = :u'),
    db.prepare('DELETE FROM push_sent WHERE user_id = :u'),
    db.prepare('DELETE FROM login_codes WHERE email = (SELECT email FROM users WHERE id = :u)'),
    // L'email sparisce: al suo posto un segnaposto che non è un indirizzo, quindi con questo account non si entra più.
    db.prepare(
      `UPDATE users SET email = 'eliminato:' || id, time_zone = NULL, quiet_from = NULL, quiet_to = NULL, deleted_at = :now
       WHERE id = :u`,
    ),
  ]

  return {
    /** Toglie i dati personali e gli accessi. Le partite restano, perché fanno parte delle classifiche degli altri. */
    anonymize(userId: string, now: number) {
      for (const statement of statements) {
        const params: Record<string, string | number> = { u: userId }
        if (statement.sourceSQL.includes(':now')) params.now = now
        statement.run(params)
      }
    },
  }
}
