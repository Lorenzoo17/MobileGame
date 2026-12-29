import type { Database } from '../db/database.ts'
import type { Challenge } from '../models/challenge.ts'

type ChallengeRow = {
  id: string
  group_id: string
  day: string
  game_id: string
  rules_version: number
  data: string
  best_score: number | null
  second_data: string | null
  second_best: number | null
  created_at: number
  closed_at: number | null
}

const rowToChallenge = (row: ChallengeRow): Challenge => ({
  id: row.id,
  groupId: row.group_id,
  day: row.day,
  gameId: row.game_id,
  rulesVersion: row.rules_version,
  data: JSON.parse(row.data),
  bestScore: row.best_score,
  second: row.second_data === null ? null : { data: JSON.parse(row.second_data) as unknown, bestScore: row.second_best },
  createdAt: row.created_at,
  closedAt: row.closed_at,
})

export function createChallengeDao(db: Database) {
  // Se due persone aprono la giornata insieme, la seconda trova la sfida della prima invece di fallire.
  const insert = db.prepare(
    `INSERT INTO challenges (id, group_id, day, game_id, rules_version, data, best_score, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (group_id, day) DO NOTHING`,
  )
  const byDay = db.prepare('SELECT * FROM challenges WHERE group_id = ? AND day = ?')
  const between = db.prepare('SELECT * FROM challenges WHERE group_id = ? AND day BETWEEN ? AND ?')
  const missingBest = db.prepare('SELECT * FROM challenges WHERE best_score IS NULL')
  const setBest = db.prepare('UPDATE challenges SET best_score = ? WHERE id = ?')
  const close = db.prepare('UPDATE challenges SET closed_at = ? WHERE group_id = ? AND day = ? AND closed_at IS NULL')
  const markFull = db.prepare('UPDATE challenges SET full_at = ? WHERE group_id = ? AND day = ? AND full_at IS NULL')
  const setSecond = db.prepare(
    'UPDATE challenges SET second_data = ?, second_best = ? WHERE group_id = ? AND day = ? AND second_data IS NULL',
  )
  const reopen = db.prepare('UPDATE challenges SET closed_at = NULL, full_at = CASE WHEN ? THEN full_at END WHERE group_id = ? AND day = ?')
  // Tutto in una istruzione: se nel frattempo qualcuno consegna, la sfida non cambia più.
  const replace = db.prepare(
    `UPDATE challenges SET game_id = ?, rules_version = ?, data = ?, best_score = ?, second_data = NULL, second_best = NULL, created_at = ?
     WHERE group_id = ? AND day = ? AND (game_id <> ? OR rules_version <> ?) AND closed_at IS NULL
       AND NOT EXISTS (SELECT 1 FROM results r WHERE r.group_id = challenges.group_id AND r.day = challenges.day)
       AND NOT EXISTS (SELECT 1 FROM attempts a WHERE a.group_id = challenges.group_id AND a.day = challenges.day)`,
  )
  const lastBefore = db.prepare(
    `SELECT c.day FROM challenges c WHERE c.group_id = ? AND c.day < ?
       AND EXISTS (SELECT 1 FROM results r WHERE r.group_id = c.group_id AND r.day = c.day)
     ORDER BY c.day DESC LIMIT 1`,
  )

  const recentGames = db.prepare('SELECT game_id FROM challenges WHERE group_id = ? AND day < ? ORDER BY day DESC LIMIT ?')

  return {
    /** I giochi delle ultime sfide del gruppo prima di quel giorno, dal più recente. */
    listRecentGames(groupId: string, before: string, limit: number): string[] {
      return (recentGames.all(groupId, before, limit) as { game_id: string }[]).map((r) => r.game_id)
    },
    /** Salva la sfida se il giorno è libero e restituisce quella che c'è davvero. */
    insertOrFind(challenge: Challenge): Challenge {
      const { id, groupId, day, gameId, rulesVersion, data, bestScore, createdAt } = challenge
      insert.run(id, groupId, day, gameId, rulesVersion, JSON.stringify(data), bestScore, createdAt)
      return this.find(groupId, day)!
    },
    /**
     * Mette un altro gioco (o le sue regole nuove) al posto di quello della sfida, ma solo se ancora nessuno l'ha consegnata né iniziata.
     * Restituisce la sfida che c'è davvero dopo il tentativo.
     */
    replaceUnplayed(challenge: Challenge): Challenge {
      const { groupId, day, gameId, rulesVersion, data, bestScore, createdAt } = challenge
      replace.run(gameId, rulesVersion, JSON.stringify(data), bestScore, createdAt, groupId, day, gameId, rulesVersion)
      return this.find(groupId, day)!
    },
    find(groupId: string, day: string): Challenge | null {
      const row = byDay.get(groupId, day) as ChallengeRow | undefined
      return row ? rowToChallenge(row) : null
    },
    listBetween(groupId: string, startDay: string, endDay: string): Challenge[] {
      return (between.all(groupId, startDay, endDay) as ChallengeRow[]).map(rowToChallenge)
    },
    /** Le sfide nate prima che il massimo si salvasse. */
    listMissingBest(): Challenge[] {
      return (missingBest.all() as ChallengeRow[]).map(rowToChallenge)
    },
    setBest(id: string, bestScore: number) {
      setBest.run(bestScore, id)
    },
    close(groupId: string, day: string, now: number) {
      close.run(now, groupId, day)
    },
    /** Hanno giocato tutti almeno una volta: conta la prima. */
    markFull(groupId: string, day: string, now: number) {
      markFull.run(now, groupId, day)
    },
    /** stillFull = hanno già giocato tutti, ma qualcuno ha ancora un tentativo. */
    reopen(groupId: string, day: string, stillFull: boolean) {
      reopen.run(stillFull ? 1 : 0, groupId, day)
    },
    /** Salva la seconda partita, se non c'è già, e restituisce la sfida com'è davvero. */
    setSecond(groupId: string, day: string, data: unknown, bestScore: number | null): Challenge {
      setSecond.run(JSON.stringify(data), bestScore, groupId, day)
      return this.find(groupId, day)!
    },
    /** L'ultimo giorno passato in cui qualcuno ha giocato. */
    findLastPlayedDay(groupId: string, before: string): string | null {
      return (lastBefore.get(groupId, before) as { day: string } | undefined)?.day ?? null
    },
  }
}
