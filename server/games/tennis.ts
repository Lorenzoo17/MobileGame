import { GAMES } from '../../shared/games.ts'
import {
  acceptableTennis,
  countTennis,
  generateTennisData,
  sampleTennisMoves,
  tennisAccuracy,
  tennisLimitMs,
  tennisMoveSchema,
  type TennisData,
  type TennisMove,
} from '../../shared/tennis.ts'
import type { GameModule } from './types.ts'

/**
 * Tennis in fiera: un turno solo, senza fine. Un punto per ogni pallina presa; alla prima persa è finita, e a parità
 * conta quanto ci si è arrivati vicini. Il telefono manda dove e quando ha preso ogni pallina: qui si rifà il volo
 * e si controlla che il giocatore potesse davvero esserci.
 */
export const tennisGame: GameModule<TennisData, TennisMove> = {
  id: 'tennis',
  info: GAMES.tennis,
  rulesVersion: 1,
  generate: () => generateTennisData(),
  moveSchema: tennisMoveSchema,
  evaluate: countTennis,
  accuracy: (_data, { score }) => tennisAccuracy(score),
  invalidMoveMessage: 'Queste palline non tornano.',
  sampleMoves: sampleTennisMoves,
  rounds: {
    limitsMs: (data) => [tennisLimitMs(data)],
    view: (data) => data,
    roundSchema: tennisMoveSchema.nullable(),
    acceptRound: (data, _round, move: TennisMove, elapsedMs) => acceptableTennis(data, move, elapsedMs),
    assemble: ([move]: (TennisMove | null)[]) => move ?? { hits: [], miss: null },
    split: (move) => [move],
  },
}
