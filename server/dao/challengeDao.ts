import type { FerryMap } from '../../shared/ferry.ts'
import type { GameId } from '../../shared/games.ts'
import type { Database } from '../db/database.ts'
import type { Challenge } from '../models/challenge.ts'

type ChallengeRow = { group_id: string; day: string; game_id: string; data: string; created_at: number }

const rowToChallenge = (row: ChallengeRow): Challenge => ({
  groupId: row.group_id,
  day: row.day,
  gameId: row.game_id as GameId,
  data: JSON.parse(row.data) as FerryMap,
  createdAt: row.created_at,
})

export function createChallengeDao(db: Database) {
  const insert = db.prepare('INSERT INTO challenges (group_id, day, game_id, data, created_at) VALUES (?, ?, ?, ?, ?)')
  const byDay = db.prepare('SELECT * FROM challenges WHERE group_id = ? AND day = ?')
  const between = db.prepare('SELECT * FROM challenges WHERE group_id = ? AND day BETWEEN ? AND ?')
  const lastBefore = db.prepare(
    `SELECT c.day FROM challenges c WHERE c.group_id = ? AND c.day < ?
       AND EXISTS (SELECT 1 FROM results r WHERE r.group_id = c.group_id AND r.day = c.day)
     ORDER BY c.day DESC LIMIT 1`,
  )

  return {
    insert(challenge: Challenge) {
      const { groupId, day, gameId, data, createdAt } = challenge
      insert.run(groupId, day, gameId, JSON.stringify(data), createdAt)
    },
    find(groupId: string, day: string): Challenge | null {
      const row = byDay.get(groupId, day) as ChallengeRow | undefined
      return row ? rowToChallenge(row) : null
    },
    listBetween(groupId: string, startDay: string, endDay: string): Challenge[] {
      return (between.all(groupId, startDay, endDay) as ChallengeRow[]).map(rowToChallenge)
    },
    /** L'ultimo giorno passato in cui qualcuno ha giocato. */
    findLastPlayedDay(groupId: string, before: string): string | null {
      return (lastBefore.get(groupId, before) as { day: string } | undefined)?.day ?? null
    },
  }
}
