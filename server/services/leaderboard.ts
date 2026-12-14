import type { Result } from '../models/result.ts'

export const BEST_DAYS = 4

/** Un risultato con i punti che vale per la classifica. */
export type ScoredResult = Result & { points: number }

type Standing = { userId: string; position: number; points: number; daysPlayed: number }

const beats = (a: Result, b: Result) => a.score > b.score || (a.score === b.score && a.tiebreak > b.tiebreak)

/** Una sfida è chiusa quando il giorno è finito o quando hanno giocato tutti. */
export const isClosed = (day: string, today: string, playedIds: string[], memberIds: string[]) =>
  day < today || memberIds.every((id) => playedIds.includes(id))

/** Piazzamenti di una giornata: 1 + quanti hanno fatto meglio, quindi i pari merito condividono la posizione. */
export const rankDay = (results: ScoredResult[]) =>
  results
    .map((result) => ({ result, position: 1 + results.filter((other) => beats(other, result)).length }))
    .sort((a, b) => a.position - b.position)

/** Classifica stagionale: somma dei 4 giorni migliori. La sfida di oggi conta da subito. */
export function rankSeason(results: ScoredResult[], memberIds: string[]) {
  const pointsByUser = new Map<string, number[]>(memberIds.map((id) => [id, []]))
  // Chi ha lasciato il gruppo non compare in classifica.
  for (const { userId, points } of results) pointsByUser.get(userId)?.push(points)

  const totals = [...pointsByUser].map(([userId, points]) => ({
    userId,
    daysPlayed: points.length,
    points: points
      .sort((a, b) => b - a)
      .slice(0, BEST_DAYS)
      .reduce((sum, p) => sum + p, 0),
  }))
  const standings: Standing[] = totals
    .map((t) => ({ ...t, position: 1 + totals.filter((other) => other.points > t.points).length }))
    .sort((a, b) => a.position - b.position || b.daysPlayed - a.daysPlayed)

  return { challengesPlayed: new Set(results.map((r) => r.day)).size, standings }
}
