import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { whole, type QuickRules } from './common.ts'

/* Segui la freccia: trenta secondi, dal primo gesto, per strisciare il dito dove dice la freccia. */

export const ARROWS_MS = 30_000
/** Dopo uno sbaglio si resta fermi così a lungo, con la stessa freccia. */
export const STUN_MS = 600
/** Una strisciata vera dura almeno così. */
export const MIN_SWIPE_MS = 90
const MAX_SWIPES = Math.ceil(ARROWS_MS / MIN_SWIPE_MS)

export const ARROWS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [15, 25],
  [32, 60],
  [50, 85],
  [70, 100],
]

/** 0 su, 1 destra, 2 giù, 3 sinistra. */
export type Dir = 0 | 1 | 2 | 3
export type ArrowsData = { dirs: Dir[] }
/** Ogni gesto: i ms dal gesto prima × 4 + la direzione; il primo parte da zero. */
export type ArrowsMove = { swipes: number[] }

export type ArrowsEnd = { right: number; wrong: number; last: number }
export function readSwipes({ dirs }: ArrowsData, { swipes }: ArrowsMove): ArrowsEnd | null {
  const out: ArrowsEnd = { right: 0, wrong: 0, last: 0 }
  let at = 0
  let free = 0
  for (const [i, swipe] of swipes.entries()) {
    const gap = Math.floor(swipe / 4)
    if (i ? gap < MIN_SWIPE_MS : gap !== 0) return null
    at += gap
    if (at > ARROWS_MS || at < free) return null
    if (swipe % 4 === dirs[out.right]) {
      out.right++
      out.last = at
    } else {
      out.wrong++
      free = at + STUN_MS
    }
  }
  return out
}

export const arrowsRules: QuickRules<ArrowsData, ArrowsMove> = {
  limitMs: 50_000,
  generate(random = Math.random) {
    const dirs: Dir[] = []
    while (dirs.length <= MAX_SWIPES) {
      const next = whole(random, 0, 3) as Dir
      // Mai tre uguali di fila: sembrerebbe che la freccia non sia cambiata.
      if (next !== dirs.at(-1) || next !== dirs.at(-2)) dirs.push(next)
    }
    return { dirs }
  },
  schema: z.strictObject({
    swipes: z
      .array(
        z
          .int()
          .min(0)
          .max(ARROWS_MS * 4 + 3),
      )
      .max(MAX_SWIPES),
  }),
  empty: { swipes: [] },
  count(data, move) {
    const end = readSwipes(data, move)
    return end && { score: end.right, tiebreak: 0 - end.last }
  },
  lasts: (_data, { swipes }) => swipes.reduce((ms, swipe) => ms + Math.floor(swipe / 4), 0),
  accuracy: (score) => curveAccuracy(ARROWS_ACCURACY, score),
  samples: ({ dirs }) =>
    [450, 700, 1_300].map((gap) => ({
      swipes: Array.from({ length: Math.floor(ARROWS_MS / gap) }, (_, i) => (i ? gap * 4 : 0) + dirs[i]!),
    })),
}
