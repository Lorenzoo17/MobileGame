import { GAMES } from '../../shared/games.ts'
import {
  acceptableTraffic,
  countTraffic,
  generateTrafficData,
  sampleTrafficMoves,
  TRAFFIC_LIMIT_MS,
  trafficAccuracy,
  trafficMoveSchema,
  type TrafficData,
  type TrafficMove,
} from '../../shared/traffic.ts'
import type { GameModule } from './types.ts'

/**
 * Ingorgo alla fiera: un turno solo, finché non ci si scontra o non si riempie una coda. Il traffico è uguale per tutti.
 * Il telefono manda solo quale veicolo si è toccato e quando: qui si rifà tutto il traffico e si conta chi è passato.
 */
export const trafficGame: GameModule<TrafficData, TrafficMove> = {
  id: 'ingorgo',
  info: GAMES.ingorgo,
  rulesVersion: 1,
  generate: () => generateTrafficData(),
  moveSchema: trafficMoveSchema,
  evaluate: countTraffic,
  accuracy: (_data, { score }) => trafficAccuracy(score),
  invalidMoveMessage: 'Questo traffico non torna.',
  sampleMoves: sampleTrafficMoves,
  rounds: {
    limitsMs: () => [TRAFFIC_LIMIT_MS],
    view: (data) => data,
    roundSchema: trafficMoveSchema.nullable(),
    acceptRound: (data, _round, move: TrafficMove, elapsedMs) => acceptableTraffic(data, move, elapsedMs),
    assemble: ([move]: (TrafficMove | null)[]) => move ?? { taps: [] },
    split: (move) => [move],
  },
}
