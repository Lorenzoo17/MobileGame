import type { Context } from '../context.ts'
import type { AnyGame } from '../games/types.ts'

/**
 * Il gioco del giorno di un gruppo: a caso, diverso da gruppo a gruppo, e mai uno uscito lì da poco.
 * A parità di gruppo, giorno e storico esce sempre lo stesso, così lo si può annunciare (in Home, nelle notifiche)
 * prima ancora che qualcuno apra la sfida.
 */
export function createGameOfDay({ daos: { challenges }, games }: Pick<Context, 'daos' | 'games'>) {
  return (groupId: string, day: string): AnyGame => games.pick(groupId, day, challenges.listRecentGames(groupId, day, games.restFor))
}
