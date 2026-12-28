import { GAMES } from '../../shared/games.ts'
import {
  acceptableGravity,
  countGravity,
  generateGravityData,
  GRAVITY_LIMIT_MS,
  gravityAccuracy,
  gravityMoveSchema,
  sampleGravityMoves,
  type GravityData,
  type GravityMove,
} from '../../shared/gravity.ts'
import type { GameModule } from './types.ts'

/**
 * La casa sottosopra: un turno solo, senza fine. Un punto al metro e cinque a gettone, fino al primo urto; a parità contano
 * i centimetri. Il telefono manda solo quando si è toccato: qui si rifà la corsa e si trova l'urto.
 */
export const gravityGame: GameModule<GravityData, GravityMove> = {
  id: 'gravita',
  info: GAMES.gravita,
  rulesVersion: 1,
  generate: () => generateGravityData(),
  moveSchema: gravityMoveSchema,
  evaluate: countGravity,
  accuracy: (_data, { score }) => gravityAccuracy(score),
  invalidMoveMessage: 'Questa corsa non torna.',
  sampleMoves: sampleGravityMoves,
  rounds: {
    limitsMs: () => [GRAVITY_LIMIT_MS],
    view: (data) => data,
    roundSchema: gravityMoveSchema.nullable(),
    acceptRound: (data, _round, move: GravityMove, elapsedMs) => acceptableGravity(data, move, elapsedMs),
    assemble: ([move]: (GravityMove | null)[]) => move ?? { taps: [] },
    split: (move) => [move],
  },
}
