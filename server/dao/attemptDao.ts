import type { Database } from '../db/database.ts'
import type { Attempt, AttemptRound } from '../models/attempt.ts'

type AttemptRow = {
  group_id: string
  user_id: string
  day: string
  number: number
  rounds: string
  created_at: number
  finished_at: number | null
  score: number | null
  accuracy: number | null
  forfeit: number
}

const rowToAttempt = (row: AttemptRow): Attempt => ({
  groupId: row.group_id,
  userId: row.user_id,
  day: row.day,
  number: row.number,
  rounds: JSON.parse(row.rounds) as AttemptRound[],
  createdAt: row.created_at,
  finishedAt: row.finished_at,
  score: row.score,
  accuracy: row.accuracy,
  forfeit: row.forfeit === 1,
})

export function createAttemptDao(db: Database) {
  const insert = db.prepare(
    `INSERT INTO attempts (group_id, user_id, day, number, rounds, created_at) VALUES (?, ?, ?, ?, '[]', ?)
     ON CONFLICT (group_id, day, user_id, number) DO NOTHING`,
  )
  const ofDay = db.prepare('SELECT * FROM attempts WHERE group_id = ? AND day = ? AND user_id = ? ORDER BY number')
  const save = db.prepare('UPDATE attempts SET rounds = ? WHERE group_id = ? AND day = ? AND user_id = ? AND number = ?')
  const finish = db.prepare(
    `UPDATE attempts SET finished_at = ?, score = ?, accuracy = ?, forfeit = ?
     WHERE group_id = ? AND day = ? AND user_id = ? AND number = ?`,
  )
  const finished = db.prepare(
    'SELECT user_id, count(*) AS n FROM attempts WHERE group_id = ? AND day = ? AND finished_at IS NOT NULL GROUP BY user_id',
  )
  // In corso, o abbandonati e non ancora chiusi.
  const open = db.prepare('SELECT * FROM attempts WHERE finished_at IS NULL')
  const openIn = db.prepare('SELECT * FROM attempts WHERE group_id = ? AND finished_at IS NULL')
  const insertPractice = db.prepare(
    `INSERT INTO practices (group_id, user_id, day, game_id, created_at) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (group_id, day, user_id, game_id) DO NOTHING`,
  )
  const practice = db.prepare('SELECT 1 FROM practices WHERE group_id = ? AND day = ? AND user_id = ? AND game_id = ?')

  return {
    /** Comincia il tentativo con questo numero. */
    insert(groupId: string, userId: string, day: string, number: number, now: number): Attempt {
      insert.run(groupId, userId, day, number, now)
      return this.listOf(groupId, userId, day).find((a) => a.number === number)!
    },
    /** I tentativi di una persona in un giorno, dal primo. */
    listOf(groupId: string, userId: string, day: string): Attempt[] {
      return (ofDay.all(groupId, day, userId) as AttemptRow[]).map(rowToAttempt)
    },
    saveRounds({ groupId, userId, day, number, rounds }: Attempt) {
      save.run(JSON.stringify(rounds), groupId, day, userId, number)
    },
    finish({ groupId, userId, day, number }: Attempt, result: { score: number; accuracy: number; forfeit: boolean }, now: number) {
      finish.run(now, result.score, result.accuracy, result.forfeit ? 1 : 0, groupId, day, userId, number)
    },
    /** Quanti tentativi ha finito ognuno, in un giorno. */
    countFinished(groupId: string, day: string): Map<string, number> {
      return new Map((finished.all(groupId, day) as { user_id: string; n: number }[]).map((r) => [r.user_id, r.n]))
    },
    /** I tentativi non finiti, di un gruppo o di tutti. */
    listOpen(groupId?: string): Attempt[] {
      const rows = (groupId ? openIn.all(groupId) : open.all()) as AttemptRow[]
      return rows.map(rowToAttempt)
    },
    /** Segna che la prova è stata usata. false se lo era già. */
    usePractice(groupId: string, userId: string, day: string, gameId: string, now: number): boolean {
      return insertPractice.run(groupId, userId, day, gameId, now).changes === 1
    },
    hasPracticed(groupId: string, userId: string, day: string, gameId: string): boolean {
      return practice.get(groupId, day, userId, gameId) !== undefined
    },
  }
}
