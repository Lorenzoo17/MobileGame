import type { GameId } from '../../shared/games.ts'
import { weekdayOf } from '../lib/season.ts'
import { ferryGame } from './ferry.ts'
import type { GameModule } from './types.ts'

// I dati di ogni gioco hanno una forma diversa: qui dentro restano generici.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyGame = GameModule<any, any>

/** I giochi pronti. Un gioco del catalogo che non è qui non esce mai come sfida. */
const READY: Partial<Record<GameId, AnyGame>> = { traghetto: ferryGame }

export function gameModule(id: GameId): AnyGame {
  const game = READY[id]
  if (!game) throw new Error(`Il gioco ${id} non è ancora pronto.`)
  return game
}

export const isReady = (id: GameId) => id in READY

/** Rotazione settimanale (pagina 12 del primo PDF). Indice 0 = lunedì. */
const ROTATION: readonly GameId[] = ['traghetto', 'asta', 'posta', 'traghetto', 'asta', 'posta', 'traghetto']

/** Finché un gioco non è pronto, al suo posto c'è il Traghetto: così si gioca ogni giorno. */
export function gameForDay(day: string): GameId {
  const id = ROTATION[weekdayOf(day)]
  return isReady(id) ? id : 'traghetto'
}
