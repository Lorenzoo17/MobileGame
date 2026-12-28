import { z } from 'zod'
import { AVATAR_SHAPES, type AvatarShape } from '../avatar.ts'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { ease, whole, type QuickRules } from './common.ts'

/*
 * Trova l'intruso: tanti personaggi uguali, e uno che ha qualcosa di diverso. Ogni volta che lo si trova ne arrivano di
 * più, con una differenza più piccola. Quarantacinque secondi, dal primo tocco; ogni sbaglio ne toglie tre.
 */

export const ODD_MS = 45_000
export const ODD_SLIP_MS = 3_000
export const MIN_LOOK_MS = 200
const CROWDS = 80
const MAX_TOUCHES = 150

export const ODD_ACCURACY: AccuracyCurve = [
  [0, 0],
  [6, 25],
  [13, 60],
  [21, 85],
  [32, 100],
]

/** Cosa ha di diverso: un occhio chiuso, un altro sorriso, un sopracciglio alzato, una sagoma un po' più larga. */
export const TRAITS = ['occhio', 'bocca', 'ciglio', 'forma'] as const
export type Trait = (typeof TRAITS)[number]
/** big: quanto è grande la differenza, da 1 in giù. tint: il colore di tutti. */
export type Crowd = { cols: number; rows: number; shape: AvatarShape; tint: number; trait: Trait; big: number; spot: number }
export type OddData = { crowds: Crowd[] }
/** Ogni tocco: i ms dal tocco prima × 100 + la casella; il primo parte da zero. */
export type OddMove = { touches: number[] }

const GRIDS = [
  [2, 3],
  [3, 3],
  [3, 4],
  [4, 4],
  [4, 5],
  [5, 5],
  [5, 6],
] as const

export type OddEnd = { found: number; wrong: number; last: number; left: number }
export function readTouches({ crowds }: OddData, { touches }: OddMove): OddEnd | null {
  const out: OddEnd = { found: 0, wrong: 0, last: 0, left: ODD_MS }
  let at = 0
  for (const [i, touch] of touches.entries()) {
    const gap = Math.floor(touch / 100)
    const cell = touch % 100
    const crowd = crowds[out.found]
    if (!crowd || cell >= crowd.cols * crowd.rows || (i ? gap < MIN_LOOK_MS : gap !== 0)) return null
    at += gap
    out.left -= gap
    if (out.left < 0) return null
    if (cell === crowd.spot) {
      out.found++
      out.last = at
    } else {
      out.wrong++
      out.left = Math.max(0, out.left - ODD_SLIP_MS)
    }
  }
  return out
}

export const oddRules: QuickRules<OddData, OddMove> = {
  limitMs: 75_000,
  generate(random = Math.random) {
    const crowds: Crowd[] = []
    while (crowds.length < CROWDS) {
      const i = crowds.length
      const [cols, rows] = GRIDS[Math.min(GRIDS.length - 1, Math.floor(i / 2))]!
      const last = crowds.at(-1)
      const shape = AVATAR_SHAPES[whole(random, 0, AVATAR_SHAPES.length - 1)]!
      const trait = TRAITS[whole(random, 0, TRAITS.length - 1)]!
      const tint = whole(random, 0, 4)
      if (shape === last?.shape || trait === last?.trait || tint === last?.tint) continue
      crowds.push({
        cols,
        rows,
        shape,
        tint,
        trait,
        big: Math.round(ease(1, 0.5, 9, i) * 100) / 100,
        spot: whole(random, 0, cols * rows - 1),
      })
    }
    return { crowds }
  },
  schema: z.strictObject({
    touches: z
      .array(
        z
          .int()
          .min(0)
          .max(ODD_MS * 100 + 99),
      )
      .max(MAX_TOUCHES),
  }),
  empty: { touches: [] },
  count(data, move) {
    const end = readTouches(data, move)
    return end && { score: end.found, tiebreak: 0 - end.last }
  },
  lasts: (_data, { touches }) => touches.reduce((ms, touch) => ms + Math.floor(touch / 100), 0),
  accuracy: (score) => curveAccuracy(ODD_ACCURACY, score),
  samples: ({ crowds }) =>
    [1_900, 3_000, 5_500].map((gap) => ({
      touches: Array.from({ length: Math.floor(ODD_MS / gap) }, (_, i) => (i ? gap * 100 : 0) + crowds[i]!.spot),
    })),
}
