import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, sum, whole, type QuickRules, type Random } from './common.ts'

/* Quanti erano?: un mucchio di cose appare per meno di un secondo, poi si dice quante erano. */

export const FLASH_MS = 900
/** Da quante a quante, a ogni prova. */
export const RANGES = [
  [5, 9],
  [7, 14],
  [11, 20],
  [17, 28],
  [24, 36],
  [30, 42],
] as const
export const GUESSES = RANGES.length
export const MOST = 60
export const EXACT_POINTS = 50
/** Il campo dove appaiono, e quanto è grande ogni cosa. */
export const TRAY = 100
export const THING = 9.5

export const HOWMANY_ACCURACY: AccuracyCurve = [
  [0, 0],
  [250, 15],
  [400, 50],
  [570, 85],
  [750, 100],
]

/** things: il disegno, da 0 a 5. */
export type Heap = { things: number; spots: [x: number, y: number][] }
export type HowmanyData = { heaps: Heap[] }
export type HowmanyMove = { guesses: number[] }

/** Cento punti meno lo sbaglio, più un premio a chi le conta giuste. */
export function heapPoints(real: number, guess: number) {
  if (guess === real) return 100 + EXACT_POINTS
  return Math.max(0, 100 - Math.round((300 * Math.abs(guess - real)) / real))
}

function scatter(random: Random, count: number): [number, number][] {
  const out: [number, number][] = []
  // Poche cose stanno larghe, tante si stringono: mai una sopra l'altra.
  let apart = Math.min(24, 74 / Math.sqrt(count))
  let tries = 0
  while (out.length < count) {
    const next: [number, number] = [Math.round(between(random, 6, TRAY - 6)), Math.round(between(random, 6, TRAY - 6))]
    if (out.every(([x, y]) => Math.hypot(x - next[0], y - next[1]) >= apart)) out.push(next)
    else if (++tries % 150 === 0) {
      apart *= 0.95
      // Incastrati male: si ricomincia, piuttosto che sovrapporsi.
      if (apart < THING) {
        out.length = 0
        apart = Math.min(24, 74 / Math.sqrt(count))
      }
    }
  }
  return out
}

export const howmanyRules: QuickRules<HowmanyData, HowmanyMove> = {
  limitMs: 90_000,
  generate(random = Math.random) {
    const first = whole(random, 0, 5)
    return { heaps: RANGES.map(([low, high], i) => ({ things: (first + i) % 6, spots: scatter(random, whole(random, low, high)) })) }
  },
  schema: z.strictObject({ guesses: z.array(z.int().min(0).max(MOST)).max(GUESSES) }),
  empty: { guesses: [] },
  count({ heaps }, { guesses }) {
    return {
      score: sum(guesses.map((guess, i) => heapPoints(heaps[i]!.spots.length, guess))),
      tiebreak: guesses.filter((guess, i) => guess === heaps[i]!.spots.length).length,
    }
  },
  lasts: (_data, { guesses }) => guesses.length * FLASH_MS,
  accuracy: (score) => curveAccuracy(HOWMANY_ACCURACY, score),
  samples: ({ heaps }) => [
    { guesses: heaps.map(({ spots }, i) => spots.length + (i < 3 ? 0 : i - 2)) },
    { guesses: heaps.map(({ spots }, i) => Math.round(spots.length * (i % 2 ? 1.15 : 0.85))) },
    { guesses: heaps.map(() => 20) },
  ],
}
