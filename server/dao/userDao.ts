import type { AvatarDto } from '../../shared/api.ts'
import type { AvatarColor, AvatarShape } from '../../shared/avatar.ts'
import type { Database } from '../db/database.ts'
import type { User } from '../models/user.ts'

export type AvatarRow = { avatar_shape: string; avatar_color: string }
export type UserRow = AvatarRow & { id: string; email: string; created_at: number; onboarded_at: number | null }

export const rowToAvatar = (row: AvatarRow): AvatarDto => ({
  shape: row.avatar_shape as AvatarShape,
  color: row.avatar_color as AvatarColor,
})

export const rowToUser = (row: UserRow): User => ({
  id: row.id,
  email: row.email,
  avatar: rowToAvatar(row),
  createdAt: row.created_at,
  onboardedAt: row.onboarded_at,
})

export function createUserDao(db: Database) {
  const insert = db.prepare(
    'INSERT INTO users (id, email, avatar_shape, avatar_color, created_at) VALUES (?, ?, ?, ?, ?)',
  )
  const byEmail = db.prepare('SELECT * FROM users WHERE email = ?')
  const updateAvatar = db.prepare('UPDATE users SET avatar_shape = ?, avatar_color = ? WHERE id = ?')
  const onboarded = db.prepare('UPDATE users SET onboarded_at = ? WHERE id = ? AND onboarded_at IS NULL')

  return {
    insert(user: User) {
      insert.run(user.id, user.email, user.avatar.shape, user.avatar.color, user.createdAt)
    },
    findByEmail(email: string): User | null {
      const row = byEmail.get(email) as UserRow | undefined
      return row ? rowToUser(row) : null
    },
    /** Vale solo la prima volta: rivederle dalla guida non cambia la data. */
    markOnboarded(userId: string, now: number) {
      onboarded.run(now, userId)
    },
    updateAvatar(userId: string, avatar: AvatarDto) {
      updateAvatar.run(avatar.shape, avatar.color, userId)
    },
  }
}
