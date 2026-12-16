import { GAMES } from '../../shared/games.ts'
import {
  bestSuitcase,
  countSuitcase,
  generateSuitcaseData,
  packed,
  placementsSchema,
  sampleSuitcaseMoves,
  suitcaseAccuracy,
  SUITCASE_LIMIT_MS,
  suitcaseMoveSchema,
  type Placement,
  type SuitcaseData,
  type SuitcaseMove,
} from '../../shared/suitcase.ts'
import type { GameModule } from './types.ts'

/**
 * La valigia dei premi. Il punteggio è il valore dei pezzi portati, lo spareggio le caselle libere.
 * Un turno solo, con il tempo: i pezzi si vedono quando comincia, alla fine arriva la valigia com'è.
 */
export const suitcaseGame: GameModule<SuitcaseData, SuitcaseMove> = {
  id: 'valigia',
  info: GAMES.valigia,
  rulesVersion: 1,
  generate: () => generateSuitcaseData(),
  moveSchema: suitcaseMoveSchema,
  evaluate: countSuitcase,
  best: (data) => bestSuitcase(data).value,
  accuracy: (data, { score }) => suitcaseAccuracy(score, bestSuitcase(data).value),
  invalidMoveMessage: 'I pezzi non stanno così nella valigia.',
  sampleMoves: sampleSuitcaseMoves,
  rounds: {
    limitsMs: () => [SUITCASE_LIMIT_MS],
    view: (data) => data,
    // Allo zero arriva la valigia com'è in quel momento.
    roundSchema: placementsSchema.nullable(),
    acceptRound: (data, _round, placements: Placement[]) => packed(data, placements) !== null,
    assemble: ([placements]: (Placement[] | null)[]) => ({ placements: placements ?? [] }),
    split: ({ placements }) => [placements],
  },
}
