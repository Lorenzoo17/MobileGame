import type { FerryMove } from '../../shared/api.ts'
import type { GameId } from '../../shared/games.ts'
import type { Database } from '../db/database.ts'
import type { Result } from '../models/result.ts'

type ResultRow = {
  group_id: string
  user_id: string
  day: string
  game_id: string
  score: number
  tiebreak: number
  move: string | null
  created_at: number
}

const rowToResult = (row: ResultRow): Result => ({
  groupId: row.group_id,
  userId: row.user_id,
  day: row.day,
  gameId: row.game_id as GameId,
  score: row.score,
  tiebreak: row.tiebreak,
  move: row.move === null ? null : (JSON.parse(row.move) as FerryMove),
  createdAt: row.created_at,
})

export function createResultDao(db: Database) {
  const insert = db.prepare(
    'INSERT INTO results (group_id, user_id, day, game_id, score, tiebreak, move, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
  )
  const between = db.prepare('SELECT * FROM results WHERE group_id = ? AND day BETWEEN ? AND ? ORDER BY day')

  return {
    insert(result: Result) {
      const { groupId, userId, day, gameId, score, tiebreak, move, createdAt } = result
      insert.run(groupId, userId, day, gameId, score, tiebreak, move && JSON.stringify(move), createdAt)
    },
    listBetween(groupId: string, startDay: string, endDay: string): Result[] {
      return (between.all(groupId, startDay, endDay) as ResultRow[]).map(rowToResult)
    },
  }
}
