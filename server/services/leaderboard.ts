import { dayPoints } from '../../shared/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Result } from '../models/result.ts'

/** Chi abbandona perde con tutti quelli che hanno finito la partita; fra chi abbandona nessuno batte l'altro. */
const beats = (a: Result, b: Result) =>
  !a.forfeit && (b.forfeit || a.score > b.score || (a.score === b.score && a.tiebreak > b.tiebreak))

/** Una sfida è chiusa quando il giorno è finito o quando hanno giocato tutti (e resta chiusa anche se entra qualcuno). */
export const isClosed = (challenge: Pick<Challenge, 'day' | 'closedAt'>, today: string) =>
  challenge.day < today || challenge.closedAt !== null

/**
 * Piazzamenti e punti di una giornata. Battere qualcuno = punteggio più alto, o uguale con spareggio migliore.
 * I pari merito condividono la posizione e non si battono a vicenda.
 * Finché la giornata è aperta i punti possono salire: chi gioca dopo e fa peggio è un amico battuto in più.
 */
export function rankDay(results: Result[]) {
  return results
    .map((result) => {
      const beaten = results.filter((other) => beats(result, other)).length
      const position = 1 + results.filter((other) => beats(other, result)).length
      return { result, position, beaten, points: result.forfeit ? 0 : dayPoints(result.accuracy, beaten, result.day) }
    })
    .sort((a, b) => a.position - b.position)
}

export type Standing = { userId: string; position: number; points: number; daysPlayed: number }

/**
 * Classifica della stagione: la somma dei punti di tutte le giornate.
 * Contano tutti quelli che hanno giocato, più gli eventuali altri passati in playerIds (a zero).
 */
export function rankSeason(results: Result[], playerIds: string[] = []) {
  const pointsByUser = new Map<string, number[]>(playerIds.map((id) => [id, []]))
  for (const played of Map.groupBy(results, (r) => r.day).values()) {
    for (const { result, points } of rankDay(played)) {
      pointsByUser.set(result.userId, [...(pointsByUser.get(result.userId) ?? []), points])
    }
  }
  const totals = [...pointsByUser].map(([userId, points]) => ({
    userId,
    daysPlayed: points.length,
    points: points.reduce((sum, p) => sum + p, 0),
  }))
  const standings: Standing[] = totals
    .map((t) => ({ ...t, position: 1 + totals.filter((other) => other.points > t.points).length }))
    .sort((a, b) => a.position - b.position || b.daysPlayed - a.daysPlayed)

  return { challengesPlayed: new Set(results.map((r) => r.day)).size, standings }
}
