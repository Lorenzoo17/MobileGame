import type { GameId } from '../../../../shared/games.ts'
import { ferryClient } from '../ferry/ferryClient.tsx'
import { lightsClient } from '../lights/lightsClient.tsx'
import { sliceClient } from '../slice/sliceClient.tsx'
import type { ClientGame } from './types.ts'

// Ogni gioco ha dati e mosse di forma diversa: le pagine li passano al modulo senza guardarci dentro.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClientGame = ClientGame<any, any, any, any>

const CLIENT_GAMES: Partial<Record<GameId, AnyClientGame>> = { traghetto: ferryClient, fetta: sliceClient, luci: lightsClient }

/** Il punteggio a parole; chi ha abbandonato una partita a tempo ha perso la sfida. */
export const scoreText = (gameId: string, score: number, forfeit = false) =>
  forfeit ? 'sfida persa' : (clientGame(gameId)?.describeScore(score) ?? String(score))

/** Quello che si legge in classifica per tutti i giochi: la precisione, base dei punti. */
export const precisionText = (accuracy: number, forfeit = false) => (forfeit ? 'sfida persa' : `precisione ${accuracy}%`)

/** null se questa versione dell'app non conosce ancora il gioco. */
export const clientGame = (id: string): AnyClientGame | null =>
  Object.hasOwn(CLIENT_GAMES, id) ? (CLIENT_GAMES[id as GameId] ?? null) : null
