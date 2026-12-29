import type { Database } from '../db/database.ts'
import type { Result } from '../models/result.ts'

type ResultRow = {
  group_id: string
  user_id: string
  day: string
  game_id: string
  score: number
  tiebreak: number
  /** NULL solo per le partite giocate prima della migrazione 013, finché il server non riparte. */
  accuracy: number | null
  attempt: number
  move: string | null
  forfeit: number
  created_at: number
}

const rowToResult = (row: ResultRow): Result => ({
  groupId: row.group_id,
  userId: row.user_id,
  day: row.day,
  gameId: row.game_id,
  score: row.score,
  tiebreak: row.tiebreak,
  accuracy: row.accuracy ?? 0,
  forfeit: row.forfeit === 1,
  attempt: row.attempt,
  move: row.move === null ? null : (JSON.parse(row.move) as unknown),
  createdAt: row.created_at,
})

const toJson = (move: unknown) => (move == null ? null : JSON.stringify(move))

export function createResultDao(db: Database) {
  const insert = db.prepare(
    'INSERT INTO results (group_id, user_id, day, game_id, score, tiebreak, accuracy, forfeit, attempt, move, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
  const replace = db.prepare(
    `UPDATE results SET score = ?, tiebreak = ?, accuracy = ?, forfeit = ?, attempt = ?, move = ?, created_at = ?
     WHERE group_id = ? AND user_id = ? AND day = ?`,
  )
  const missingAccuracy = db.prepare('SELECT * FROM results WHERE accuracy IS NULL')
  const setAccuracy = db.prepare('UPDATE results SET accuracy = ? WHERE group_id = ? AND user_id = ? AND day = ?')
  const between = db.prepare('SELECT * FROM results WHERE group_id = ? AND day BETWEEN ? AND ? ORDER BY day')
  const scores = db.prepare(
    `SELECT group_id, user_id, day, game_id, score, tiebreak, accuracy, forfeit, attempt, NULL AS move, created_at
     FROM results WHERE group_id = ? AND day BETWEEN ? AND ? ORDER BY day`,
  )

  return {
    insert(result: Result) {
      const { groupId, userId, day, gameId, score, tiebreak, accuracy, forfeit, attempt, move, createdAt } = result
      insert.run(groupId, userId, day, gameId, score, tiebreak, accuracy, forfeit ? 1 : 0, attempt, toJson(move), createdAt)
    },
    /** Il secondo tentativo è andato meglio: prende il posto del primo. */
    replace(result: Result) {
      const { groupId, userId, day, score, tiebreak, accuracy, forfeit, attempt, move, createdAt } = result
      replace.run(score, tiebreak, accuracy, forfeit ? 1 : 0, attempt, toJson(move), createdAt, groupId, userId, day)
    },
    /** Le partite giocate prima che la precisione si salvasse. */
    listMissingAccuracy(): Result[] {
      return (missingAccuracy.all() as ResultRow[]).map(rowToResult)
    },
    setAccuracy({ groupId, userId, day }: Pick<Result, 'groupId' | 'userId' | 'day'>, accuracy: number) {
      setAccuracy.run(accuracy, groupId, userId, day)
    },
    /** Come listBetween ma senza le mosse, che pesano: per punti, posizioni e calendario. */
    listScores(groupId: string, startDay: string, endDay: string): Result[] {
      return (scores.all(groupId, startDay, endDay) as ResultRow[]).map(rowToResult)
    },
    listBetween(groupId: string, startDay: string, endDay: string): Result[] {
      return (between.all(groupId, startDay, endDay) as ResultRow[]).map(rowToResult)
    },
  }
}
