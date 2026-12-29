import { MAX_ATTEMPTS } from '../../shared/api.ts'
import type { Context } from '../context.ts'
import type { Challenge } from '../models/challenge.ts'

/**
 * Quanti tentativi ha ognuno nella sfida di un giorno. I giochi a turni ne hanno due; dove si manda
 * la mossa intera i dati si vedono subito, quindi l'invio è uno solo.
 */
export function createTurns({ daos: { attempts, results }, games }: Pick<Context, 'daos' | 'games'>) {
  const isTimed = (gameId: string) => !!games.find(gameId)?.rounds
  const maxFor = (gameId: string) => (isTimed(gameId) ? MAX_ATTEMPTS : 1)

  return {
    isTimed,
    maxFor,
    /** Chi non può più giocare: ha finito tutti i suoi tentativi. */
    finishedBy({ groupId, day, gameId }: Pick<Challenge, 'groupId' | 'day' | 'gameId'>): Set<string> {
      if (!isTimed(gameId)) return new Set(results.listScores(groupId, day, day).map((r) => r.userId))
      const max = maxFor(gameId)
      return new Set([...attempts.countFinished(groupId, day)].flatMap(([id, n]) => (n >= max ? [id] : [])))
    },
  }
}
