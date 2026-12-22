import {
  acceptableBand,
  bandAccuracy,
  bandMoveSchema,
  countBand,
  generateBandData,
  limitOf,
  sampleBandMoves,
  type BandData,
  type BandMove,
} from '../../shared/band.ts'
import { GAMES } from '../../shared/games.ts'
import type { GameModule } from './types.ts'

/**
 * La banda stonata: un turno solo, un brano di circa un minuto uguale per tutti.
 * Il telefono manda solo quando si è premuto e lasciato ogni musicista: qui si rifà il concerto e si contano i punti.
 */
export const bandGame: GameModule<BandData, BandMove> = {
  id: 'banda',
  info: GAMES.banda,
  rulesVersion: 1,
  generate: () => generateBandData(),
  moveSchema: bandMoveSchema,
  evaluate: countBand,
  accuracy: (data, { score }) => bandAccuracy(data, score),
  invalidMoveMessage: 'Questo concerto non torna.',
  sampleMoves: sampleBandMoves,
  rounds: {
    limitsMs: (data) => [limitOf(data)],
    view: (data) => data,
    roundSchema: bandMoveSchema.nullable(),
    acceptRound: (_data, _round, move: BandMove, elapsedMs) => acceptableBand(move, elapsedMs),
    assemble: ([move]: (BandMove | null)[]) => move ?? { presses: [] },
    split: (move) => [move],
  },
}
