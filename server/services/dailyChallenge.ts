import { randomUUID } from 'node:crypto'
import type { Context } from '../context.ts'
import { notFound } from '../lib/errors.ts'
import { dayIn } from '../lib/season.ts'
import type { Challenge } from '../models/challenge.ts'
import type { Group } from '../models/group.ts'
import { createReopening } from './closing.ts'

/** La sfida di un giorno per un gruppo: la usano la partita normale e quella a turni. */
export function createDailyChallenge({ daos, games, clock }: Pick<Context, 'daos' | 'games' | 'clock'>) {
  const { challenges } = daos
  const reopenIfMissing = createReopening({ daos })
  const todayOf = (group: Group) => dayIn(group.timeZone, clock())

  const newChallenge = (group: Group, day: string): Challenge => {
    const game = games.forDay(day)
    const data = game.generate()
    return {
      id: randomUUID(),
      groupId: group.id,
      day,
      gameId: game.id,
      rulesVersion: game.rulesVersion,
      data,
      bestScore: game.best?.(data) ?? null,
      createdAt: clock(),
      closedAt: null,
    }
  }

  /**
   * La prima persona che apre la giornata fa nascere la sfida; da lì in poi è la stessa per tutti.
   * Se oggi il gioco del giorno è cambiato, o sono cambiate le sue regole (rulesVersion),
   * e nessuno l'ha ancora consegnata né iniziata, la sfida si rifà con quello nuovo.
   * Da rivedere quando si decide la rotazione vera.
   */
  const challengeOn = (group: Group, day: string): Challenge => {
    const isToday = day === todayOf(group)
    // Chi è entrato dopo che avevano giocato tutti: la sfida di oggi si riapre anche per lui.
    if (isToday) reopenIfMissing(group.id, day)
    const existing = challenges.find(group.id, day)
    const upToDate = (c: Challenge) => c.gameId === games.forDay(day).id && c.rulesVersion === games.forDay(day).rulesVersion
    if (existing && (!isToday || existing.closedAt !== null || upToDate(existing))) return existing
    if (!isToday) throw notFound('Non c’è nessuna sfida in questo giorno.')
    const fresh = newChallenge(group, day)
    return existing ? challenges.replaceUnplayed(fresh) : challenges.insertOrFind(fresh)
  }

  return { todayOf, challengeOn }
}
