import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { sum, type QuickRules } from './common.ts'

/* Dita veloci: dieci secondi, dal primo tocco, per gonfiare il pallone. Ogni tocco una pompata. */

export const PUMP_MS = 10_000
/** Due tocchi più vicini di così contano uno: battere con tutta la mano non aiuta. */
export const MIN_GAP_MS = 45
export const TAPS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [40, 30],
  [65, 60],
  [95, 85],
  [130, 100],
]

export type TapsData = { ms: number }
/** Quanti ms sono passati fra un tocco e l'altro; il primo è zero. */
export type TapsMove = { taps: number[] }

export const tapsRules: QuickRules<TapsData, TapsMove> = {
  limitMs: 30_000,
  generate: () => ({ ms: PUMP_MS }),
  schema: z.strictObject({ taps: z.array(z.int().min(0).max(PUMP_MS)).max(Math.floor(PUMP_MS / MIN_GAP_MS) + 1) }),
  empty: { taps: [] },
  count({ ms }, { taps }) {
    const last = sum(taps)
    if (last > ms || taps.some((gap, i) => (i ? gap < MIN_GAP_MS : gap !== 0))) return null
    return { score: taps.length, tiebreak: 0 - last }
  },
  lasts: (_data, { taps }) => sum(taps),
  accuracy: (score) => curveAccuracy(TAPS_ACCURACY, score),
  samples: () => [90, 130, 200, 400].map((gap) => ({ taps: Array.from({ length: Math.floor(PUMP_MS / gap) }, (_, i) => (i ? gap : 0)) })),
}
