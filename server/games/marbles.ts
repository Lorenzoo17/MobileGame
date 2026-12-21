import { GAMES } from '../../shared/games.ts'
import {
  acceptableMarbles,
  countMarbles,
  generateMarbleData,
  MARBLES_LIMIT_MS,
  marbleMoveSchema,
  marblesAccuracy,
  sampleMarbleMoves,
  type MarbleData,
  type MarbleMove,
} from '../../shared/marbles.ts'
import type { GameModule } from './types.ts'

/**
 * La pista delle biglie: un turno solo con cinque lanci. Conta la distanza totale delle biglie dal centro,
 * in millimetri: il punteggio è il peggio possibile meno quella, così cresce quando si gioca meglio.
 * Il telefono manda solo le spinte: qui si rifanno tutti i rotolamenti.
 */
export const marblesGame: GameModule<MarbleData, MarbleMove> = {
  id: 'biglie',
  info: GAMES.biglie,
  rulesVersion: 1,
  generate: () => generateMarbleData(),
  moveSchema: marbleMoveSchema,
  evaluate: countMarbles,
  accuracy: (_data, { score }) => marblesAccuracy(score),
  invalidMoveMessage: 'Questi lanci non tornano.',
  sampleMoves: sampleMarbleMoves,
  rounds: {
    limitsMs: () => [MARBLES_LIMIT_MS],
    view: (data) => data,
    roundSchema: marbleMoveSchema.nullable(),
    acceptRound: (data, _round, move: MarbleMove, elapsedMs) => acceptableMarbles(data, move, elapsedMs),
    assemble: ([move]: (MarbleMove | null)[]) => move ?? { shots: [] },
    split: (move) => [move],
  },
}
