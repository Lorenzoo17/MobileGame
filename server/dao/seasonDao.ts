import type { Database } from '../db/database.ts'
import type { Member } from '../models/group.ts'
import { rowToAvatar, type AvatarRow } from './userDao.ts'

/** Una riga della classifica salvata a fine stagione. */
export type SeasonStanding = { player: Member; position: number; points: number; daysPlayed: number }

type StandingRow = AvatarRow & { user_id: string; name: string; position: number; points: number; days_played: number }

export function createSeasonDao(db: Database) {
  const insert = db.prepare(
    `INSERT INTO season_standings
       (group_id, season, user_id, name, avatar_shape, avatar_color, position, points, days_played, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  )
  const list = db.prepare(
    'SELECT * FROM season_standings WHERE group_id = ? AND season = ? ORDER BY position, days_played DESC, name',
  )

  return {
    save(groupId: string, season: string, standings: SeasonStanding[], now: number) {
      for (const { player, position, points, daysPlayed } of standings) {
        insert.run(groupId, season, player.id, player.name, player.avatar.shape, player.avatar.color, position, points, daysPlayed, now)
      }
    },
    list(groupId: string, season: string): SeasonStanding[] {
      return (list.all(groupId, season) as StandingRow[]).map((row) => ({
        player: { id: row.user_id, name: row.name, avatar: rowToAvatar(row) },
        position: row.position,
        points: row.points,
        daysPlayed: row.days_played,
      }))
    },
  }
}
