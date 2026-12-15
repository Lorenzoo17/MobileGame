import type { Database } from '../db/database.ts'

export type Reaction = { toUser: string; fromUser: string; emoji: string }

/** Reazioni fra amici. */
export function createSocialDao(db: Database) {
  const setReaction = db.prepare(
    `INSERT INTO reactions (group_id, day, to_user, from_user, emoji, created_at) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT DO UPDATE SET emoji = excluded.emoji, created_at = excluded.created_at`,
  )
  const removeReaction = db.prepare('DELETE FROM reactions WHERE group_id = ? AND day = ? AND to_user = ? AND from_user = ?')
  const reactions = db.prepare(
    'SELECT to_user, from_user, emoji FROM reactions WHERE group_id = ? AND day = ? ORDER BY created_at',
  )

  return {
    setReaction(groupId: string, day: string, reaction: Reaction, now: number) {
      setReaction.run(groupId, day, reaction.toUser, reaction.fromUser, reaction.emoji, now)
    },
    removeReaction(groupId: string, day: string, toUser: string, fromUser: string) {
      removeReaction.run(groupId, day, toUser, fromUser)
    },
    listReactions(groupId: string, day: string): Reaction[] {
      return (reactions.all(groupId, day) as { to_user: string; from_user: string; emoji: string }[]).map((r) => ({
        toUser: r.to_user,
        fromUser: r.from_user,
        emoji: r.emoji,
      }))
    },
  }
}
