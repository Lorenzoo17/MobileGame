import {
  acceptableRoad,
  countRoad,
  generateRoadData,
  ROAD_LIMIT_MS,
  roadAccuracy,
  roadMoveSchema,
  sampleRoadMoves,
  type RoadData,
  type RoadMove,
} from '../../shared/road.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * Strada libera: un turno solo, senza fine. Un punto al metro fino al primo urto; stessi metri, pari merito.
 * Il telefono manda solo quando si è cambiata corsia e quale: qui si rifà il viaggio e si trova lo schianto.
 */
export const roadGame: GameModule<RoadData, RoadMove> = {
  id: 'strada',
  info: GAMES.strada,
  rulesVersion: 2,
  generate: () => generateRoadData(),
  moveSchema: roadMoveSchema,
  evaluate: countRoad,
  accuracy: (_data, { score }) => roadAccuracy(score),
  invalidMoveMessage: 'Questo viaggio non torna.',
  sampleMoves: sampleRoadMoves,
  rounds: {
    limitsMs: () => [ROAD_LIMIT_MS],
    view: (data) => data,
    roundSchema: roadMoveSchema.nullable(),
    acceptRound: (data, _round, move: RoadMove, elapsedMs) => acceptableRoad(data, move, elapsedMs),
    assemble: ([move]: (RoadMove | null)[]) => move ?? { turns: [] },
    split: (move) => [move],
  },
}
