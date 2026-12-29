import { useQuery, type QueryClient } from '@tanstack/react-query'
import type { GameId } from '../../../../shared/games.ts'
import type { ClientGame } from './types.ts'

// Ogni gioco ha dati e mosse di forma diversa: le pagine li passano al modulo senza guardarci dentro.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type AnyClientGame = ClientGame<any, any, any, any>

/** Il codice di ogni gioco si scarica solo quando serve: chi gioca alla Canoa non aspetta gli altri venti. */
const LOADERS: Record<GameId, () => Promise<AnyClientGame>> = {
  traghetto: () => import('../ferry/ferryClient.tsx').then((m) => m.ferryClient),
  luci: () => import('../lights/lightsClient.tsx').then((m) => m.lightsClient),
  torre: () => import('../tower/towerClient.tsx').then((m) => m.towerClient),
  cilindri: () => import('../cups/cupsClient.tsx').then((m) => m.cupsClient),
  valigia: () => import('../suitcase/suitcaseClient.tsx').then((m) => m.suitcaseClient),
  rullo: () => import('../roller/rollerClient.tsx').then((m) => m.rollerClient),
  trenino: () => import('../train/trainClient.tsx').then((m) => m.trainClient),
  tennis: () => import('../tennis/tennisClient.tsx').then((m) => m.tennisClient),
  canoa: () => import('../canoe/canoeClient.tsx').then((m) => m.canoeClient),
  corsa: () => import('../runner/runnerClient.tsx').then((m) => m.runnerClient),
  biglie: () => import('../marbles/marblesClient.tsx').then((m) => m.marblesClient),
  gelati: () => import('../gelato/gelatoClient.tsx').then((m) => m.gelatoClient),
  banda: () => import('../band/bandClient.tsx').then((m) => m.bandClient),
  ingorgo: () => import('../traffic/trafficClient.tsx').then((m) => m.trafficClient),
  pesca: () => import('../fishing/fishingClient.tsx').then((m) => m.fishingClient),
  filo: () => import('../wires/wiresClient.tsx').then((m) => m.wiresClient),
  tubi: () => import('../pipes/pipesClient.tsx').then((m) => m.pipesClient),
  popcorn: () => import('../popcorn/popcornClient.tsx').then((m) => m.popcornClient),
  scrigno: () => import('../lock/lockClient.tsx').then((m) => m.lockClient),
  biglietto: () => import('../ticket/ticketClient.tsx').then((m) => m.ticketClient),
  pannello: () => import('../panel/panelClient.tsx').then((m) => m.panelClient),
  ladro: () => import('../thief/thiefClient.tsx').then((m) => m.thiefClient),
  magneti: () => import('../magnets/magnetsClient.tsx').then((m) => m.magnetsClient),
  strada: () => import('../road/roadClient.tsx').then((m) => m.roadClient),
  conquista: () => import('../conquest/conquestClient.tsx').then((m) => m.conquestClient),
  volo: () => import('../swing/swingClient.tsx').then((m) => m.swingClient),
  gravita: () => import('../gravity/gravityClient.tsx').then((m) => m.gravityClient),
  equilibrio: () => import('../balance/balanceClient.tsx').then((m) => m.balanceClient),
  riflessi: () => import('../quick/React.tsx').then((m) => m.reactClient),
  conti: () => import('../quick/Maths.tsx').then((m) => m.mathsClient),
  centro: () => import('../quick/Center.tsx').then((m) => m.centerClient),
  blocchi: () => import('../quick/Stack.tsx').then((m) => m.stackClient),
  coltelli: () => import('../quick/Knives.tsx').then((m) => m.knivesClient),
  frecce: () => import('../quick/Arrows.tsx').then((m) => m.arrowsClient),
  serpente: () => import('../quick/Snake.tsx').then((m) => m.snakeClient),
  corda: () => import('../quick/Rope.tsx').then((m) => m.ropeClient),
  cronometro: () => import('../quick/Stopwatch.tsx').then((m) => m.stopwatchClient),
  palloncini: () => import('../quick/Order.tsx').then((m) => m.orderClient),
  colori: () => import('../quick/Ink.tsx').then((m) => m.inkClient),
  rana: () => import('../quick/Frog.tsx').then((m) => m.frogClient),
  intruso: () => import('../quick/Odd.tsx').then((m) => m.oddClient),
  misura: () => import('../quick/Measure.tsx').then((m) => m.measureClient),
  ghiaccio: () => import('../quick/Ice.tsx').then((m) => m.iceClient),
  mosca: () => import('../quick/Fly.tsx').then((m) => m.flyClient),
  quanti: () => import('../quick/Howmany.tsx').then((m) => m.howmanyClient),
  gonfia: () => import('../quick/Inflate.tsx').then((m) => m.inflateClient),
  polarita: () => import('../quick/Sparks.tsx').then((m) => m.sparksClient),
  pollaio: () => import('../quick/Coop.tsx').then((m) => m.coopClient),
  cerchio: () => import('../quick/Circle.tsx').then((m) => m.circleClient),
  lampadine: () => import('../quick/Bulbs.tsx').then((m) => m.bulbsClient),
  uova: () => import('../quick/Eggs.tsx').then((m) => m.eggsClient),
}

/** false se questa versione dell'app non conosce ancora il gioco. */
export const knowsGame = (id: string): id is GameId => Object.hasOwn(LOADERS, id)

const codeOf = (id: GameId) => ({
  queryKey: ['game-code', id],
  queryFn: () =>
    LOADERS[id]().catch(() => {
      throw new Error('Il gioco non si è caricato. Controlla la connessione e riprova.')
    }),
  staleTime: Infinity,
  gcTime: Infinity,
  networkMode: 'always' as const,
})

/** Si porta avanti il lavoro: mentre si guarda la sfida di oggi il suo gioco si scarica già. */
export const prepareGame = (client: QueryClient, id: string) => {
  if (knowsGame(id)) void client.prefetchQuery(codeOf(id))
}

/** Il modulo di un gioco: finché non è arrivato game manca, e se non arriva c'è error. */
export function useClientGame(id: string | undefined) {
  const known = id !== undefined && knowsGame(id)
  const { data, error } = useQuery({ ...codeOf(known ? id : 'traghetto'), enabled: known })
  return { game: known ? data : undefined, error: known ? error : null }
}

/** Dopo un aggiornamento dell'app i file vecchi non ci sono più: per riprovare si ricarica la pagina. */
export const retryGame = () => window.location.reload()
