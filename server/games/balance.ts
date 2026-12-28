import { GAMES } from '../../shared/games.ts'
import {
  acceptableBalance,
  BALANCE_LIMIT_MS,
  balanceAccuracy,
  balanceMoveSchema,
  countBalance,
  generateBalanceData,
  sampleBalanceMoves,
  type BalanceData,
  type BalanceMove,
} from '../../shared/balance.ts'
import type { GameModule } from './types.ts'

/**
 * Equilibrio precario: un turno solo, senza fine. Contano i metri fatti sulla corda, che valgono di più da dritti e di
 * corsa. Il telefono manda solo quando si è toccato e da che parte: qui si rifà la camminata e si trova la caduta.
 */
export const balanceGame: GameModule<BalanceData, BalanceMove> = {
  id: 'equilibrio',
  info: GAMES.equilibrio,
  rulesVersion: 1,
  generate: () => generateBalanceData(),
  moveSchema: balanceMoveSchema,
  evaluate: countBalance,
  accuracy: (_data, { score }) => balanceAccuracy(score),
  invalidMoveMessage: 'Questa camminata non torna.',
  sampleMoves: sampleBalanceMoves,
  rounds: {
    limitsMs: () => [BALANCE_LIMIT_MS],
    view: (data) => data,
    roundSchema: balanceMoveSchema.nullable(),
    acceptRound: (data, _round, move: BalanceMove, elapsedMs) => acceptableBalance(data, move, elapsedMs),
    assemble: ([move]: (BalanceMove | null)[]) => move ?? { presses: [] },
    split: (move) => [move],
  },
}
