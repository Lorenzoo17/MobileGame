import { GAMES } from '../../shared/games.ts'
import {
  countSuitcase,
  generateSuitcaseData,
  levelsOf,
  packed,
  packingSchema,
  sampleSuitcaseMoves,
  suitcaseAccuracy,
  SUITCASE_LIMITS_MS,
  suitcaseMoveSchema,
  type Packing,
  type SuitcaseData,
  type SuitcaseMove,
} from '../../shared/suitcase.ts'
import type { GameModule } from './types.ts'

/**
 * La valigia dei premi: tre valigie, una per turno. Punti: il valore portato per 10 più i secondi rimasti
 * alla chiusura; lo spareggio è il tempo rimasto al millisecondo. Il tempo lo misura il server.
 */
export const suitcaseGame: GameModule<SuitcaseData, SuitcaseMove> = {
  id: 'valigia',
  info: GAMES.valigia,
  rulesVersion: 2,
  generate: () => generateSuitcaseData(),
  moveSchema: suitcaseMoveSchema,
  evaluate: countSuitcase,
  accuracy: (data, _outcome, move) => suitcaseAccuracy(data, move),
  invalidMoveMessage: 'I pezzi non stanno così nella valigia.',
  sampleMoves: sampleSuitcaseMoves,
  rounds: {
    limitsMs: (data) => SUITCASE_LIMITS_MS.slice(0, levelsOf(data).length),
    view: (data, round) => levelsOf(data)[round],
    // Allo zero arriva la valigia com'è in quel momento.
    roundSchema: packingSchema.nullable(),
    acceptRound: (data, round, packing: Packing) => packed(levelsOf(data)[round]!, packing.placements) !== null,
    // Il momento della chiusura è quello in cui la mossa arriva al server.
    stamp: (_data, round, packing: Packing, elapsedMs) => ({
      ...packing,
      ms: Math.min(SUITCASE_LIMITS_MS[round]!, Math.max(0, elapsedMs)),
    }),
    assemble: (packings: (Packing | null)[]) => ({
      levels: packings.map((p, i) => p ?? { placements: [], ms: SUITCASE_LIMITS_MS[i]! }),
    }),
    split: ({ levels }) => levels,
  },
}
