import type { GameId } from '../../shared/games.ts'
import { weekdayOf } from '../lib/season.ts'
import { ferryGame } from './ferry.ts'
import type { AnyGame } from './types.ts'

/** I giochi pronti. Un gioco del catalogo che non è qui non esce mai come sfida. */
export const READY_GAMES: readonly AnyGame[] = [ferryGame]

/** Rotazione settimanale (pagina 12 del primo PDF). Indice 0 = lunedì. */
const ROTATION: readonly GameId[] = ['traghetto', 'asta', 'posta', 'traghetto', 'asta', 'posta', 'traghetto']
const weekly = (day: string): string => ROTATION[weekdayOf(day)]!

export type GameRegistry = {
  /** Tutti i giochi che possono uscire. */
  all: readonly AnyGame[]
  /** Il gioco con questo id, se c'è. */
  find(id: string): AnyGame | undefined
  /** Come find, per le sfide già nate: un gioco che manca è un errore del server. */
  get(id: string): AnyGame
  /** Il gioco della sfida di quel giorno. */
  forDay(day: string): AnyGame
}

/**
 * I giochi che il server usa: di solito quelli pronti, con la rotazione settimanale.
 * Nei test si scelgono i giochi e, con schedule, quale esce in ogni giorno.
 */
export function createGameRegistry(games: readonly AnyGame[] = READY_GAMES, schedule: (day: string) => string = weekly): GameRegistry {
  const [first] = games
  if (!first) throw new Error('Serve almeno un gioco pronto.')
  const byId = new Map(games.map((game) => [game.id, game]))
  return {
    all: games,
    find: (id) => byId.get(id),
    get(id) {
      const game = byId.get(id)
      if (!game) throw new Error(`Il gioco ${id} non è pronto.`)
      return game
    },
    // Finché il gioco del giorno non è pronto, al suo posto c'è il primo della lista: così si gioca ogni giorno.
    forDay: (day) => byId.get(schedule(day)) ?? first,
  }
}
