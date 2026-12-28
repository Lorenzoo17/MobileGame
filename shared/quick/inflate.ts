import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { sum, type QuickRules } from './common.ts'

/* Gonfia e scoppia: due pompe da premere una volta per una, per far scoppiare tre palloncini il prima possibile. */

/** Quante pompate reggono i tre palloncini. */
export const NEEDS = [30, 40, 50]
/** Quanta aria esce a premere due volte la stessa pompa. */
export const LEAK = 3
export const INFLATE_MS = 60_000
export const MIN_PRESS_MS = 35
/** Una pompata che manca allo scadere del tempo. */
export const SHORT_MS = 375
export const INFLATE_WORST_MS = INFLATE_MS + sum(NEEDS) * SHORT_MS
const MAX_PRESSES = 1_500

export const INFLATE_ACCURACY: AccuracyCurve = [
  [INFLATE_WORST_MS - 75_000, 0],
  [INFLATE_WORST_MS - 38_000, 30],
  [INFLATE_WORST_MS - 23_000, 60],
  [INFLATE_WORST_MS - 14_500, 85],
  [INFLATE_WORST_MS - 9_500, 100],
]

export type Side = 0 | 1
export type InflateData = { needs: number[] }
/** Ogni pressione: i ms da quella prima × 2 + la pompa (0 sinistra, 1 destra); la prima parte da zero. */
export type InflateMove = { presses: number[] }

export type Inflate = { balloon: number; air: number; side: Side | null; ms: number; slips: number; pops: number[] }
export const beginInflate = (): Inflate => ({ balloon: 0, air: 0, side: null, ms: 0, slips: 0, pops: [] })
export type Press = 'aria' | 'scoppio' | 'perde'

export function press({ needs }: InflateData, w: Inflate, side: Side, gap: number): Press {
  w.ms += gap
  if (side === w.side) {
    w.slips++
    w.air = Math.max(0, w.air - LEAK)
    return 'perde'
  }
  w.side = side
  if (++w.air < needs[w.balloon]!) return 'aria'
  w.pops.push(w.ms)
  w.balloon++
  w.air = 0
  return 'scoppio'
}
export function playInflate(data: InflateData, { presses }: InflateMove): Inflate | null {
  const w = beginInflate()
  for (const [i, value] of presses.entries()) {
    const gap = Math.floor(value / 2)
    if (w.balloon === data.needs.length || (i ? gap < MIN_PRESS_MS : gap !== 0)) return null
    press(data, w, (value % 2) as Side, gap)
    if (w.ms > INFLATE_MS) return null
  }
  return w
}
/** I ms che valgono: il tempo del terzo scoppio, o tutto il minuto più l'aria che manca. */
export function inflateTime({ needs }: InflateData, w: Inflate) {
  if (w.balloon === needs.length) return w.ms
  return INFLATE_MS + (sum(needs.slice(w.balloon)) - w.air) * SHORT_MS
}

export const inflateRules: QuickRules<InflateData, InflateMove> = {
  limitMs: 80_000,
  generate: () => ({ needs: [...NEEDS] }),
  schema: z.strictObject({
    presses: z
      .array(
        z
          .int()
          .min(0)
          .max(INFLATE_MS * 2 + 1),
      )
      .max(MAX_PRESSES),
  }),
  empty: { presses: [] },
  count(data, move) {
    const end = playInflate(data, move)
    return end && { score: INFLATE_WORST_MS - inflateTime(data, end), tiebreak: 0 - end.slips }
  },
  lasts: (_data, { presses }) => presses.reduce((ms, value) => ms + Math.floor(value / 2), 0),
  accuracy: (score) => curveAccuracy(INFLATE_ACCURACY, score),
  samples: ({ needs }) => [
    { presses: Array.from({ length: sum(needs) }, (_, i) => (i ? 110 * 2 : 0) + (i % 2)) },
    { presses: Array.from({ length: sum(needs) }, (_, i) => (i ? 210 * 2 : 0) + (i % 2)) },
    { presses: [0, 401, 401, 400] },
  ],
}
