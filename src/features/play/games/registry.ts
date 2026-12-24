import type { GameId } from '../../../../shared/games.ts'
import { canoeClient } from '../canoe/canoeClient.tsx'
import { marblesClient } from '../marbles/marblesClient.tsx'
import { bandClient } from '../band/bandClient.tsx'
import { trafficClient } from '../traffic/trafficClient.tsx'
import { fishingClient } from '../fishing/fishingClient.tsx'
import { wiresClient } from '../wires/wiresClient.tsx'
import { pipesClient } from '../pipes/pipesClient.tsx'
import { popcornClient } from '../popcorn/popcornClient.tsx'
import { lockClient } from '../lock/lockClient.tsx'
import { ticketClient } from '../ticket/ticketClient.tsx'
import { panelClient } from '../panel/panelClient.tsx'
import { thiefClient } from '../thief/thiefClient.tsx'
import { gelatoClient } from '../gelato/gelatoClient.tsx'
import { runnerClient } from '../runner/runnerClient.tsx'
import { ferryClient } from '../ferry/ferryClient.tsx'
import { lightsClient } from '../lights/lightsClient.tsx'
import { towerClient } from '../tower/towerClient.tsx'
import { cupsClient } from '../cups/cupsClient.tsx'
import { suitcaseClient } from '../suitcase/suitcaseClient.tsx'
import { rollerClient } from '../roller/rollerClient.tsx'
import { sliceClient } from '../slice/sliceClient.tsx'
import { tennisClient } from '../tennis/tennisClient.tsx'
import { trainClient } from '../train/trainClient.tsx'
import type { ClientGame } from './types.ts'

// Ogni gioco ha dati e mosse di forma diversa: le pagine li passano al modulo senza guardarci dentro.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyClientGame = ClientGame<any, any, any, any>

const CLIENT_GAMES: Partial<Record<GameId, AnyClientGame>> = {
  traghetto: ferryClient,
  fetta: sliceClient,
  luci: lightsClient,
  torre: towerClient,
  cilindri: cupsClient,
  valigia: suitcaseClient,
  rullo: rollerClient,
  trenino: trainClient,
  tennis: tennisClient,
  canoa: canoeClient,
  corsa: runnerClient,
  biglie: marblesClient,
  gelati: gelatoClient,
  banda: bandClient,
  ingorgo: trafficClient,
  pesca: fishingClient,
  filo: wiresClient,
  tubi: pipesClient,
  popcorn: popcornClient,
  scrigno: lockClient,
  biglietto: ticketClient,
  pannello: panelClient,
  ladro: thiefClient,
}

/** Il punteggio a parole; chi ha abbandonato una partita a tempo ha perso la sfida. */
export const scoreText = (gameId: string, score: number, forfeit = false) =>
  forfeit ? 'sfida persa' : (clientGame(gameId)?.describeScore(score) ?? String(score))

/** Quello che si legge in classifica per tutti i giochi: la precisione, base dei punti. */
export const precisionText = (accuracy: number, forfeit = false) => (forfeit ? 'sfida persa' : `precisione ${accuracy}%`)

/** null se questa versione dell'app non conosce ancora il gioco. */
export const clientGame = (id: string): AnyClientGame | null =>
  Object.hasOwn(CLIENT_GAMES, id) ? (CLIENT_GAMES[id as GameId] ?? null) : null
