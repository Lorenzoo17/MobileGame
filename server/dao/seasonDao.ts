import type { Database } from '../db/database.ts'
import type { Member } from '../models/group.ts'
import { rowToAvatar, type AvatarRow } from './userDao.ts'

/** Il riepilogo del bancone a fine stagione. */
export type SeasonSummary = { challenges: number; plays: number; perfect: number; players: number }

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

  const saveSummary = db.prepare(
    `INSERT INTO season_summaries (group_id, season, challenges, plays, perfect, players, closed_at)
     VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`,
  )
  // Le stagioni con partite, prima di "before", dopo l'ultima già salvata.
  // '2026-11' || '-32' viene dopo ogni giorno di novembre: si parte dal mese successivo all'ultimo salvato.
  const pending = db.prepare(
    `SELECT DISTINCT substr(day, 1, 7) AS season FROM results
     WHERE group_id = :g AND day < :before
       AND day >= coalesce((SELECT max(season) FROM season_summaries WHERE group_id = :g) || '-32', '')
     ORDER BY season`,
  )
  const summary = db.prepare('SELECT challenges, plays, perfect, players FROM season_summaries WHERE group_id = ? AND season = ?')

  return {
    saveSummary(groupId: string, season: string, s: SeasonSummary, now: number) {
      saveSummary.run(groupId, season, s.challenges, s.plays, s.perfect, s.players, now)
    },
    /** Le stagioni giocate prima del giorno before e non ancora salvate. */
    listPending(groupId: string, before: string): string[] {
      return (pending.all({ g: groupId, before }) as { season: string }[]).map((r) => r.season)
    },
    findSummary(groupId: string, season: string): SeasonSummary | null {
      const row = summary.get(groupId, season) as SeasonSummary | undefined
      return row ? { challenges: row.challenges, plays: row.plays, perfect: row.perfect, players: row.players } : null
    },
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
