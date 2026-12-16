import type { GameId } from '../../../../shared/games.ts'
import { ferryClient } from '../ferry/ferryClient.tsx'
import type { ClientGame } from './types.ts'

// Ogni gioco ha dati e mosse di forma diversa: le pagine li passano al modulo senza guardarci dentro.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClientGame = ClientGame<any, any>

const CLIENT_GAMES: Partial<Record<GameId, AnyClientGame>> = { traghetto: ferryClient }

/** null se questa versione dell'app non conosce ancora il gioco. */
export const clientGame = (id: string): AnyClientGame | null =>
  Object.hasOwn(CLIENT_GAMES, id) ? (CLIENT_GAMES[id as GameId] ?? null) : null
