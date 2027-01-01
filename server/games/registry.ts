import { createHash } from 'node:crypto'
import { canoeGame } from './canoe.ts'
import { magnetsGame } from './magnets.ts'
import { conquestGame } from './conquest.ts'
import { roadGame } from './road.ts'
import { balanceGame } from './balance.ts'
import { gravityGame } from './gravity.ts'
import { swingGame } from './swing.ts'
import { marblesGame } from './marbles.ts'
import { bandGame } from './band.ts'
import { fishingGame } from './fishing.ts'
import { wiresGame } from './wires.ts'
import { pipesGame } from './pipes.ts'
import { popcornGame } from './popcorn.ts'
import { lockGame } from './lock.ts'
import { ticketGame } from './ticket.ts'
import { panelGame } from './panel.ts'
import { thiefGame } from './thief.ts'
import { trafficGame } from './traffic.ts'
import { gelatoGame } from './gelato.ts'
import { runnerGame } from './runner.ts'
import { ferryGame } from './ferry.ts'
import { lightsGame } from './lights.ts'
import { towerGame } from './tower.ts'
import { cupsGame } from './cups.ts'
import { suitcaseGame } from './suitcase.ts'
import { rollerGame } from './roller.ts'
import { quickGames } from './quick.ts'
import { tennisGame } from './tennis.ts'
import { trainGame } from './train.ts'
import { RETIRED_GAMES, type GameInfo } from '../../shared/games.ts'
import type { AnyGame } from './types.ts'

/** I giochi pronti, in ordine di arrivo. Un gioco del catalogo che non è qui non esce mai come sfida. */
export const READY_GAMES: readonly AnyGame[] = [
  ferryGame,
  lightsGame,
  towerGame,
  cupsGame,
  suitcaseGame,
  rollerGame,
  trainGame,
  tennisGame,
  canoeGame,
  runnerGame,
  marblesGame,
  gelatoGame,
  bandGame,
  trafficGame,
  fishingGame,
  wiresGame,
  pipesGame,
  popcornGame,
  lockGame,
  ticketGame,
  panelGame,
  thiefGame,
  magnetsGame,
  roadGame,
  conquestGame,
  swingGame,
  gravityGame,
  balanceGame,
  ...quickGames,
]

export type GameRegistry = {
  /** Tutti i giochi che possono uscire. */
  all: readonly AnyGame[]
  /** Il gioco con questo id, se c'è. */
  find(id: string): AnyGame | undefined
  /** Come find, per le sfide già nate: un gioco che manca è un errore del server. */
  get(id: string): AnyGame
  /** Nome e regole, anche di un gioco tolto dal catalogo: le partite già giocate restano nello storico. */
  infoOf(id: string): GameInfo
  /** Per quanti giorni un gioco uscito in un gruppo resta fermo, prima di poter tornare. */
  restFor: number
  /** Il gioco della sfida di quel giorno in quel gruppo. recent = gli ultimi usciti lì, che per ora non tornano. */
  pick(groupId: string, day: string, recent: readonly string[]): AnyGame
}

/**
 * I giochi che il server usa. Il gioco del giorno è a caso, gruppo per gruppo: si tira fra quelli che lì non escono
 * da un po' (tre quarti del catalogo riposano), quindi in un mese non se ne ripete nessuno. Il caso viene dal gruppo
 * e dal giorno, così la scelta non cambia da una lettura all'altra. Nei test la decide schedule, che dà l'id del gioco.
 */
export function createGameRegistry(games: readonly AnyGame[] = READY_GAMES, schedule?: (day: string) => string): GameRegistry {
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
    infoOf: (id) =>
      byId.get(id)?.info ?? { id, name: RETIRED_GAMES[id] ?? 'Un gioco di prima', tagline: '', duration: '', rules: [], points: '' },
    restFor: Math.floor(games.length * 0.75),
    pick(groupId, day, recent) {
      // Un gioco scelto a mano ma non pronto lascia il posto al primo della lista: così si gioca ogni giorno.
      if (schedule) return byId.get(schedule(day)) ?? first
      const rested = games.filter((game) => !recent.includes(game.id))
      const pool = rested.length > 0 ? rested : games
      const dice = createHash('sha256').update(`${groupId} ${day}`).digest().readUInt32BE()
      return pool[dice % pool.length]!
    },
  }
}
