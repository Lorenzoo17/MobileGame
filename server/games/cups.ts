import {
  acceptablePicks,
  clearedRound,
  countCups,
  CUPS_LIMITS_MS,
  cupsAccuracy,
  cupsMoveSchema,
  generateCupsData,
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
 * Sotto il cilindro, senza fine. Il punteggio sono i premi trovati di fila fino al primo errore.
 * Un giro alla volta: il telefono lo riceve solo quando comincia; al primo premio sbagliato, o se il tempo
 * finisce prima, la partita è finita.
 */
export const cupsGame: GameModule<CupsData, CupsMove> = {
  id: 'cilindri',
  info: GAMES.cilindri,
  rulesVersion: 3,
  generate: () => generateCupsData(),
  moveSchema: cupsMoveSchema,
  evaluate: (data, move) => (move.picks.every((p, i) => acceptablePicks(data, i, p)) ? countCups(data, move) : null),
  accuracy: (_data, { score }) => cupsAccuracy(score),
  invalidMoveMessage: 'In questo giro non ci sono così tanti premi.',
  sampleMoves: sampleCupsMoves,
  rounds: {
    // Tanti turni quanti giri: le sfide nate con le regole di prima ne hanno solo tre.
    limitsMs: (data) => CUPS_LIMITS_MS.slice(0, data.rounds.length),
    view: viewOf,
    // Allo zero arrivano i cilindri toccati fino a lì, anche nessuno.
    roundSchema: picksSchema.nullable(),
    acceptRound: (data, round, picks: Slot[]) => acceptablePicks(data, round, picks),
    assemble: (picks: (Slot[] | null)[]) => ({ picks: picks.map((p) => p ?? []) }),
    split: ({ picks }) => picks,
    over: (data, round, picks: Slot[] | null) => !clearedRound(data.rounds[round]!, picks),
  },
}
