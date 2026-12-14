import type { Result } from '../models/result.ts'

export const BEST_DAYS = 4

type Standing = { userId: string; position: number; points: number; daysPlayed: number }

const beats = (a: Result, b: Result) => a.score > b.score || (a.score === b.score && a.tiebreak > b.tiebreak)

/** Una sfida è chiusa quando il giorno è finito o quando hanno giocato tutti. */
export const isClosed = (day: string, today: string, playedIds: string[], memberIds: string[]) =>
  day < today || memberIds.every((id) => playedIds.includes(id))

/**
 * Piazzamenti di una giornata: 1 + quanti hanno fatto meglio, quindi i pari merito condividono posizione e punti.
 * Punti = 100 × (N − posizione + 1) / N: anche chi arriva ultimo guadagna qualcosa, a differenza di chi non gioca.
 * Da soli vale zero.
 */
export function rankDay(results: Result[]) {
  const n = results.length
  return results
    .map((result) => {
      const position = 1 + results.filter((other) => beats(other, result)).length
      return { result, position, points: n > 1 ? (100 * (n - position + 1)) / n : 0 }
    })
    .sort((a, b) => a.position - b.position)
}

/**
 * Classifica stagionale: somma dei 4 giorni migliori.
 * La sfida di oggi conta da subito, con i piazzamenti che avrebbe se finisse adesso.
 */
export function rankSeason(results: Result[], memberIds: string[]) {
  const days = Map.groupBy(results, (r) => r.day)

  const pointsByUser = new Map<string, number[]>(memberIds.map((id) => [id, []]))
  for (const played of days.values()) {
    // Chi ha lasciato il gruppo conta nei piazzamenti di allora, ma non compare in classifica.
    for (const { result, points } of rankDay(played)) pointsByUser.get(result.userId)?.push(points)
  }

  const totals = [...pointsByUser].map(([userId, points]) => ({
    userId,
    daysPlayed: points.length,
    points: Math.round(
      points
        .sort((a, b) => b - a)
        .slice(0, BEST_DAYS)
        .reduce((sum, p) => sum + p, 0),
    ),
  }))
  const standings: Standing[] = totals
    .map((t) => ({ ...t, position: 1 + totals.filter((other) => other.points > t.points).length }))
    .sort((a, b) => a.position - b.position || b.daysPlayed - a.daysPlayed)

  return { challengesPlayed: days.size, standings }
}
