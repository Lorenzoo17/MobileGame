import { GAMES } from '../../shared/games.ts'
import {
  acceptableWires,
  countWires,
  generateWiresData,
  sampleWiresMoves,
  wiresAccuracy,
  wiresLimitMs,
  wiresMoveSchema,
  type WiresData,
  type WiresMove,
} from '../../shared/wires.ts'
import type { GameModule } from './types.ts'

/**
 * Taglia il filo: un turno solo, un quadro dopo l'altro finché non si sbaglia o non finisce la miccia. I quadri sono
 * uguali per tutti. Il telefono manda quale presa si è tagliata e quando: qui si rifà la strada di ogni filo.
 */
export const wiresGame: GameModule<WiresData, WiresMove> = {
  id: 'filo',
  info: GAMES.filo,
  rulesVersion: 1,
  generate: () => generateWiresData(),
  moveSchema: wiresMoveSchema,
  evaluate: countWires,
  accuracy: (_data, { score }) => wiresAccuracy(score),
  invalidMoveMessage: 'Questi tagli non tornano.',
  sampleMoves: sampleWiresMoves,
  rounds: {
    limitsMs: (data) => [wiresLimitMs(data)],
    view: (data) => data,
    roundSchema: wiresMoveSchema.nullable(),
    acceptRound: (data, _round, move: WiresMove, elapsedMs) => acceptableWires(data, move, elapsedMs),
    assemble: ([move]: (WiresMove | null)[]) => move ?? { cuts: [] },
    split: (move) => [move],
  },
}
