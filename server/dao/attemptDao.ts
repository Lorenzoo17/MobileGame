import type { Database } from '../db/database.ts'
import type { Attempt, AttemptRound } from '../models/attempt.ts'

type AttemptRow = { group_id: string; user_id: string; day: string; rounds: string; created_at: number }

const rowToAttempt = (row: AttemptRow): Attempt => ({
  groupId: row.group_id,
  userId: row.user_id,
  day: row.day,
  rounds: JSON.parse(row.rounds) as AttemptRound[],
  createdAt: row.created_at,
})

export function createAttemptDao(db: Database) {
  const insert = db.prepare(
    `INSERT INTO attempts (group_id, user_id, day, rounds, created_at) VALUES (?, ?, ?, '[]', ?)
     ON CONFLICT (group_id, day, user_id) DO NOTHING`,
  )
  const one = db.prepare('SELECT * FROM attempts WHERE group_id = ? AND day = ? AND user_id = ?')
  const save = db.prepare('UPDATE attempts SET rounds = ? WHERE group_id = ? AND day = ? AND user_id = ?')
  // Le partite senza risultato: in corso, o abbandonate e non ancora chiuse.
  const open = db.prepare(
    `SELECT a.* FROM attempts a WHERE NOT EXISTS (
       SELECT 1 FROM results r WHERE r.group_id = a.group_id AND r.day = a.day AND r.user_id = a.user_id)`,
  )
  const openIn = db.prepare(
    `SELECT a.* FROM attempts a WHERE a.group_id = ? AND NOT EXISTS (
       SELECT 1 FROM results r WHERE r.group_id = a.group_id AND r.day = a.day AND r.user_id = a.user_id)`,
  )

  return {
    /** Comincia la partita, se non c'era già, e restituisce quella che c'è davvero. */
    insertOrFind(groupId: string, userId: string, day: string, now: number): Attempt {
      insert.run(groupId, userId, day, now)
      return this.find(groupId, userId, day)!
    },
    find(groupId: string, userId: string, day: string): Attempt | null {
      const row = one.get(groupId, day, userId) as AttemptRow | undefined
      return row ? rowToAttempt(row) : null
    },
    saveRounds({ groupId, userId, day, rounds }: Attempt) {
      save.run(JSON.stringify(rounds), groupId, day, userId)
    },
    /** Le partite ancora senza risultato, di un gruppo o di tutti. */
    listOpen(groupId?: string): Attempt[] {
      const rows = (groupId ? openIn.all(groupId) : open.all()) as AttemptRow[]
      return rows.map(rowToAttempt)
    },
  }
}
