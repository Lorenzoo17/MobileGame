import { GAMES } from '../../shared/games.ts'
import {
  acceptableMoves,
  countRoller,
  generateRollerData,
  rollerAccuracy,
  ROLLER_LIMIT_MS,
  rollerMoveSchema,
  rollerMovesSchema,
  sampleRollerMoves,
  type RollerData,
  type RollerMove,
} from '../../shared/roller.ts'
import type { GameModule } from './types.ts'

/**
 * Rullo di colore: un turno solo da 60 secondi. Il punteggio sono le pedane finite; lo spareggio mette insieme
 * le caselle colorate sulla pedana in corso e le mosse (meno è meglio). La partita si rifà qui dalla lista delle mosse.
 */
export const rollerGame: GameModule<RollerData, RollerMove> = {
  id: 'rullo',
  info: GAMES.rullo,
  rulesVersion: 1,
  generate: () => generateRollerData(),
  moveSchema: rollerMoveSchema,
  evaluate: countRoller,
  best: (data) => data.boards.length,
  accuracy: (data, { score, tiebreak }) => rollerAccuracy(data, score, tiebreak),
  invalidMoveMessage: 'Queste mosse non tornano.',
  sampleMoves: sampleRollerMoves,
  rounds: {
    limitsMs: () => [ROLLER_LIMIT_MS],
    view: (data) => data,
    // Allo zero valgono le mosse fatte fino a lì.
    roundSchema: rollerMovesSchema.nullable(),
    acceptRound: (_data, _round, moves: string, elapsedMs) => acceptableMoves(moves, elapsedMs),
    assemble: ([moves]: (string | null)[]) => ({ moves: moves ?? '' }),
    split: ({ moves }) => [moves],
  },
}
