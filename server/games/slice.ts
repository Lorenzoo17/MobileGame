import { GAMES } from '../../shared/games.ts'
import {
  acceptable,
  cutErrors,
  cutSchema,
  generateSliceData,
  sampleSliceMoves,
  SLICE_LIMITS_MS,
  SLICE_SCORE_BASE,
  sliceAccuracy,
  sliceMoveSchema,
  totalErrorOf,
  WORST_CUT,
  type Cut,
  type SliceData,
  type SliceMove,
} from '../../shared/slice.ts'
import type { GameModule } from './types.ts'

/**
 * La fetta perfetta. Lo scarto si conta in decimi di punto percentuale, ma il punteggio deve crescere
 * quando si gioca meglio: è SLICE_SCORE_BASE meno lo scarto totale (1500 = tre fette perfette),
 * e lo spareggio è WORST_CUT meno lo scarto del taglio peggiore.
 * Si gioca un dolce alla volta, ognuno con il suo tempo: allo zero vale il taglio disegnato, se c'è.
 */
export const sliceGame: GameModule<SliceData, SliceMove> = {
  id: 'fetta',
  info: GAMES.fetta,
  // 2: un dolce alla volta con il tempo, richieste più varie.
  rulesVersion: 2,
  generate: () => generateSliceData(),
  moveSchema: sliceMoveSchema,
  evaluate(data, { cuts }) {
    const errors = cutErrors(data, cuts)
    if (!errors) return null
    return { score: SLICE_SCORE_BASE - errors.reduce((sum, e) => sum + e, 0), tiebreak: WORST_CUT - Math.max(...errors) }
  },
  // Nessun "massimo" da mostrare: la fetta perfetta ha scarto zero.
  accuracy: (_data, { score }) => sliceAccuracy(totalErrorOf(score)),
  invalidMoveMessage: 'Ogni taglio deve attraversare il dolce da bordo a bordo.',
  sampleMoves: sampleSliceMoves,
  rounds: {
    limitsMs: () => SLICE_LIMITS_MS,
    view: (data, round) => data.cakes[round],
    roundSchema: cutSchema,
    acceptRound: (data, round, cut: Cut) => !!data.cakes[round] && acceptable(data.cakes[round], cut),
    assemble: (cuts: (Cut | null)[]) => ({ cuts }),
    split: ({ cuts }) => cuts,
  },
}
