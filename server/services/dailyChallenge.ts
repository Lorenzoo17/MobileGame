import { randomUUID } from 'node:crypto'
import type { Context } from '../context.ts'
import type { AnyGame } from '../games/types.ts'
import { notFound } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group } from '../models/group.ts'
import { createReopening } from './closing.ts'
import { createGameOfDay } from './gameOfDay.ts'

/** La partita di un tentativo: la prima o la seconda della giornata. */
export function matchOf(challenge: Challenge, number: number): { data: unknown; bestScore: number | null } {
  if (number === 1) return challenge
  if (!challenge.second) throw new Error('La seconda partita non è ancora nata.')
  return challenge.second
}

/** La sfida di un giorno per un gruppo: la usano la partita normale e quella a turni. */
export function createDailyChallenge({ daos, games, clock }: Pick<Context, 'daos' | 'games' | 'clock'>) {
  const { challenges } = daos
  const reopenIfMissing = createReopening({ daos, games })
  const gameOfDay = createGameOfDay({ daos, games })
  const todayOf = (group: Group) => dayIn(group.timeZone, clock())

  const newChallenge = (group: Group, day: string, game: AnyGame): Challenge => {
    const data = game.generate()
    return {
      id: randomUUID(),
      groupId: group.id,
      day,
      gameId: game.id,
      rulesVersion: game.rulesVersion,
      data,
      bestScore: game.best?.(data) ?? null,
      second: null,
      createdAt: clock(),
      closedAt: null,
    }
  }

  /**
   * La prima persona che apre la giornata fa nascere la sfida; da lì in poi è la stessa per tutti.
   * Se oggi il gioco del giorno è cambiato, o sono cambiate le sue regole (rulesVersion),
   * e nessuno l'ha ancora consegnata né iniziata, la sfida si rifà con quello nuovo.
   */
  const challengeOn = (group: Group, day: string): Challenge => {
    const isToday = day === todayOf(group)
    // Chi è entrato dopo che avevano giocato tutti: la sfida di oggi si riapre anche per lui.
    if (isToday) reopenIfMissing(group.id, day)
    const existing = challenges.find(group.id, day)
    if (existing && (!isToday || existing.closedAt !== null)) return existing
    if (!isToday) throw notFound('Non c’è nessuna sfida in questo giorno.')
    const game = gameOfDay(group.id, day)
    if (existing?.gameId === game.id && existing.rulesVersion === game.rulesVersion) return existing
    const fresh = newChallenge(group, day, game)
    return existing ? challenges.replaceUnplayed(fresh) : challenges.insertOrFind(fresh)
  }

  /** La sfida con la partita di questo tentativo già pronta: la seconda nasce quando la comincia il primo. */
  const withMatch = (challenge: Challenge, number: number): Challenge => {
    if (number === 1 || challenge.second) return challenge
    const game = games.get(challenge.gameId)
    const data = game.generate()
    return challenges.setSecond(challenge.groupId, challenge.day, data, game.best?.(data) ?? null)
  }

  return { todayOf, challengeOn, withMatch }
}
