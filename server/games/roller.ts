import { GAMES } from '../../shared/games.ts'
import {
  acceptableMoves,
  cleared,
  countRoller,
  generateRollerData,
  rollerAccuracy,
  rollerMoveSchema,
  rollerRunSchema,
  sampleRollerMoves,
  type RollerData,
  type RollerMove,
} from '../../shared/roller.ts'
import type { GameModule } from './types.ts'

/**
 * Rullo di colore, senza fine: ogni turno è una pedana con il suo tempo, e il telefono la riceve solo quando comincia.
 * Il punteggio sono le pedane finite; lo spareggio mette insieme le caselle colorate su quella non finita e le mosse
 * (meno è meglio). Le mosse si rifanno qui; se la pedana non è tutta colorata la partita è finita.
 */
export const rollerGame: GameModule<RollerData, RollerMove> = {
  id: 'rullo',
  info: GAMES.rullo,
  rulesVersion: 2,
  generate: () => generateRollerData(),
  moveSchema: rollerMoveSchema,
  evaluate: countRoller,
  accuracy: (_data, { score }) => rollerAccuracy(score),
  invalidMoveMessage: 'Queste mosse non tornano.',
  sampleMoves: sampleRollerMoves,
  rounds: {
    limitsMs: (data) => data.limits,
    view: (data, round) => data.boards[round],
    // Allo zero valgono le mosse fatte fino a lì.
    roundSchema: rollerRunSchema.nullable(),
    acceptRound: (_data, _round, run: string, elapsedMs) => acceptableMoves(run, elapsedMs),
    assemble: (runs: (string | null)[]) => ({ runs: runs.map((run) => run ?? '') }),
    split: ({ runs }) => runs,
    over: (data, round, run: string | null) => !cleared(data.boards[round]!, run),
  },
}
