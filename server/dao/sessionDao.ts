import type { Database } from '../db/database.ts'
import type { User } from '../models/user.ts'
import { rowToUser, type UserRow } from './userDao.ts'

/** Riceve solo l'hash dei token, mai quelli in chiaro. */
export function createSessionDao(db: Database) {
  const insert = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
  const findUser = db.prepare(
    `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ?`,
  )
  const remove = db.prepare('DELETE FROM sessions WHERE token_hash = ?')
  const removeExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?')

  return {
    insert(tokenHash: string, userId: string, expiresAt: number) {
      insert.run(tokenHash, userId, expiresAt)
    },
    findUser(tokenHash: string, now: number): User | null {
      const row = findUser.get(tokenHash, now) as UserRow | undefined
      return row ? rowToUser(row) : null
    },
    delete(tokenHash: string) {
      remove.run(tokenHash)
    },
    deleteExpired(now: number) {
      removeExpired.run(now)
    },
  }
}
