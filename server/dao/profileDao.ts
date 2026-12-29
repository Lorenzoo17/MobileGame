import type { Database } from '../db/database.ts'

/** Un gioco nel profilo: partite, record e quante vinte o perfette. */
export type GameRecord = { gameId: string; plays: number; bestScore: number; bestAccuracy: number; wins: number; perfect: number }

/** Una partita recente, con il piazzamento di quel giorno. */
export type RecentPlay = {
  groupId: string
  groupName: string
  day: string
  gameId: string
  score: number
  accuracy: number
  position: number
  beaten: number
  players: number
  decided: boolean
  /** Partita a tempo abbandonata: sfida persa, zero punti. */
  forfeit: boolean
}

export type Podium = { groupId: string; groupName: string; season: string; position: number; points: number }

/**
 * Le partite della persona con il piazzamento di quel giorno, calcolato nel database come in rankDay:
 * battere qualcuno = punteggio più alto, o uguale con spareggio migliore; i pari merito condividono la posizione.
 * :todays è un oggetto JSON { idGruppo: "AAAA-MM-GG" } con la data di oggi nel fuso di ogni gruppo:
 * una giornata è decisa quando è passata o quando la sfida si è chiusa.
 * Con recent solo le ultime :limit giornate (per lo storico), altrimenti tutte (per i totali).
 * Con :scoped = 1 contano solo i gruppi elencati in :todays (il profilo di un amico: i gruppi in comune).
 */
const myPlays = (recent: boolean) => `
  WITH my_days AS (
    SELECT group_id, day FROM results
    WHERE user_id = :u AND (:scoped = 0 OR group_id IN (SELECT key FROM json_each(:todays)))
    ${recent ? 'ORDER BY day DESC, created_at DESC LIMIT :limit' : ''}
  ),
  ranked AS (
    SELECT r.group_id, r.day, r.user_id, r.game_id, r.score, r.accuracy, r.forfeit, r.created_at,
      -- Come in services/leaderboard.ts: chi abbandona sta dietro a tutti e non batte nessuno.
      rank() OVER (PARTITION BY r.group_id, r.day ORDER BY r.forfeit, r.score DESC, r.tiebreak DESC) AS position,
      rank() OVER (PARTITION BY r.group_id, r.day ORDER BY r.forfeit DESC, r.score, r.tiebreak) - 1 AS beaten,
      count(*) OVER (PARTITION BY r.group_id, r.day) AS players
    FROM results r JOIN my_days d ON d.group_id = r.group_id AND d.day = r.day
  ),
  mine AS (
    SELECT k.group_id, g.name AS group_name, k.day, k.game_id, k.score, k.forfeit, k.created_at, k.position, k.beaten, k.players,
      coalesce(k.accuracy, 0) AS accuracy,
      coalesce(c.closed_at IS NOT NULL OR k.day < json_extract(:todays, '$."' || k.group_id || '"'), 0) AS decided
    FROM ranked k
    JOIN groups g ON g.id = k.group_id
    LEFT JOIN challenges c ON c.group_id = k.group_id AND c.day = k.day
    WHERE k.user_id = :u
  )`

export function createProfileDao(db: Database) {
  // I gruppi in cui entrambi giocano adesso.
  const common = db.prepare(
    `SELECT g.id, g.time_zone FROM group_members a
     JOIN group_members b ON b.group_id = a.group_id AND b.user_id = ? AND b.left_at IS NULL
     JOIN groups g ON g.id = a.group_id
     WHERE a.user_id = ? AND a.left_at IS NULL`,
  )
  const groupsOf = db.prepare(
    'SELECT g.id, g.time_zone FROM group_members m JOIN groups g ON g.id = m.group_id WHERE m.user_id = ?',
  )
  // Una giornata vinta: primo posto, a giornata decisa, con almeno un amico in gara.
  const games = db.prepare(`${myPlays(false)}
    SELECT game_id, count(*) AS plays, max(score) AS best_score, max(accuracy) AS best_accuracy,
      sum(position = 1 AND players > 1 AND decided AND NOT forfeit) AS wins, sum(accuracy = 100) AS perfect
    FROM mine GROUP BY game_id ORDER BY plays DESC, game_id`)
  const recent = db.prepare(`${myPlays(true)}
    SELECT * FROM mine ORDER BY day DESC, created_at DESC LIMIT :limit`)
  // La serie più lunga, e quella ancora viva (l'ultimo giorno non è prima di :since): nei giorni consecutivi la data meno il numero d'ordine resta uguale.
  const streak = db.prepare(
    `WITH d AS (
       SELECT DISTINCT day FROM results
       WHERE user_id = :u AND (:scoped = 0 OR group_id IN (SELECT key FROM json_each(:todays)))
     ),
     runs AS (SELECT day, julianday(day) - row_number() OVER (ORDER BY day) AS run FROM d)
     SELECT coalesce(max(n), 0) AS best, coalesce(max(CASE WHEN last >= :since THEN n END), 0) AS now
     FROM (SELECT count(*) AS n, max(day) AS last FROM runs GROUP BY run)`,
  )
  const podiums = db.prepare(
    `SELECT s.group_id, g.name AS group_name, s.season, s.position, s.points
     FROM season_standings s JOIN groups g ON g.id = s.group_id
     WHERE s.user_id = :u AND s.position <= 3 AND s.days_played > 0
       AND (:scoped = 0 OR s.group_id IN (SELECT key FROM json_each(:todays)))
     ORDER BY s.season DESC, s.position`,
  )

  return {
    /** I gruppi in cui la persona è stata, anche quelli da cui è uscita, con il loro fuso. */
    listGroupZones(userId: string): { id: string; timeZone: string }[] {
      return (groupsOf.all(userId) as { id: string; time_zone: string }[]).map((r) => ({ id: r.id, timeZone: r.time_zone }))
    },
    /** I gruppi attivi che due persone hanno in comune. */
    listCommonGroups(userId: string, otherId: string): { id: string; timeZone: string }[] {
      return (common.all(otherId, userId) as { id: string; time_zone: string }[]).map((r) => ({ id: r.id, timeZone: r.time_zone }))
    },
    listGames(userId: string, todays: Record<string, string>, scoped: boolean): GameRecord[] {
      type Row = { game_id: string; plays: number; best_score: number; best_accuracy: number; wins: number; perfect: number }
      return (games.all({ u: userId, todays: JSON.stringify(todays), scoped: Number(scoped) }) as Row[]).map((r) => ({
        gameId: r.game_id,
        plays: r.plays,
        bestScore: r.best_score,
        bestAccuracy: r.best_accuracy,
        wins: r.wins,
        perfect: r.perfect,
      }))
    },
    listRecent(userId: string, todays: Record<string, string>, scoped: boolean, limit: number): RecentPlay[] {
      type Row = {
        group_id: string; group_name: string; day: string; game_id: string; score: number; accuracy: number
        position: number; beaten: number; players: number; decided: number; forfeit: number
      }
      return (recent.all({ u: userId, todays: JSON.stringify(todays), scoped: Number(scoped), limit }) as Row[]).map((r) => ({
        groupId: r.group_id,
        groupName: r.group_name,
        day: r.day,
        gameId: r.game_id,
        score: r.score,
        accuracy: r.accuracy,
        position: r.position,
        beaten: r.beaten,
        players: r.players,
        decided: r.decided === 1,
        forfeit: r.forfeit === 1,
      }))
    },
    /**
     * I giorni di fila, contando un giorno se ha giocato in almeno un gruppo: il massimo di sempre e quelli in corso.
     * La serie è in corso se arriva almeno a since (ieri: oggi c'è ancora tempo per giocare).
     */
    findStreaks(userId: string, todays: Record<string, string>, scoped: boolean, since: string): { best: number; now: number } {
      const { best, now } = streak.get({ u: userId, todays: JSON.stringify(todays), scoped: Number(scoped), since }) as { best: number; now: number }
      return { best, now }
    },
    listPodiums(userId: string, todays: Record<string, string>, scoped: boolean): Podium[] {
      type Row = { group_id: string; group_name: string; season: string; position: number; points: number }
      return (podiums.all({ u: userId, todays: JSON.stringify(todays), scoped: Number(scoped) }) as Row[]).map((r) => ({
        groupId: r.group_id, groupName: r.group_name, season: r.season, position: r.position, points: r.points,
      }))
    },
  }
}
