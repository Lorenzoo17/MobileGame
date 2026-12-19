import {
  acceptableCanoe,
  CANOE_LIMIT_MS,
  canoeAccuracy,
  canoeMoveSchema,
  countCanoe,
  generateCanoeData,
  sampleCanoeMoves,
  type CanoeData,
  type CanoeMove,
} from '../../shared/canoe.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * Giù per il fiume: un turno solo, senza fine. Un punto al metro fino al primo urto; a parità contano i centimetri.
 * Il telefono manda solo quando ha dato ogni pagaiata e da che parte: qui si rifà la discesa e si trova l'urto.
 */
export const canoeGame: GameModule<CanoeData, CanoeMove> = {
  id: 'canoa',
  info: GAMES.canoa,
  rulesVersion: 2,
  generate: () => generateCanoeData(),
  moveSchema: canoeMoveSchema,
  evaluate: countCanoe,
  accuracy: (_data, { score }) => canoeAccuracy(score),
  invalidMoveMessage: 'Queste pagaiate non tornano.',
  sampleMoves: sampleCanoeMoves,
  rounds: {
    limitsMs: () => [CANOE_LIMIT_MS],
    view: (data) => data,
    roundSchema: canoeMoveSchema.nullable(),
    acceptRound: (data, _round, move: CanoeMove, elapsedMs) => acceptableCanoe(data, move, elapsedMs),
    assemble: ([move]: (CanoeMove | null)[]) => move ?? { strokes: [] },
    split: (move) => [move],
  },
}
