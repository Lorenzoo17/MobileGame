import {
  acceptablePicks,
  countCups,
  CUPS_LIMITS_MS,
  cupsAccuracy,
  cupsMoveSchema,
  generateCupsData,
  MAX_FOUND,
  picksSchema,
  sampleCupsMoves,
  viewOf,
  type CupsData,
  type CupsMove,
  type Slot,
} from '../../shared/cups.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * Sotto il cilindro. Il punteggio sono i premi trovati (al massimo 5), lo spareggio quelli dell'ultimo giro.
 * Un giro alla volta: il telefono lo riceve solo quando comincia.
 */
export const cupsGame: GameModule<CupsData, CupsMove> = {
  id: 'cilindri',
  info: GAMES.cilindri,
  rulesVersion: 1,
  generate: () => generateCupsData(),
  moveSchema: cupsMoveSchema,
  evaluate: (data, move) => (move.picks.every((p, i) => acceptablePicks(data, i, p)) ? countCups(data, move) : null),
  best: () => MAX_FOUND,
  accuracy: (_data, { score }) => cupsAccuracy(score),
  invalidMoveMessage: 'In questo giro non ci sono così tanti premi.',
  sampleMoves: sampleCupsMoves,
  rounds: {
    limitsMs: () => CUPS_LIMITS_MS,
    view: viewOf,
    // Allo zero arrivano i cilindri toccati fino a lì, anche nessuno.
    roundSchema: picksSchema.nullable(),
    acceptRound: (data, round, picks: Slot[]) => acceptablePicks(data, round, picks),
    assemble: (picks: (Slot[] | null)[]) => ({ picks: picks.map((p) => p ?? []) }),
    split: ({ picks }) => picks,
  },
}
