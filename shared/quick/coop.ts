import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { ease, sum, TICK_MS, whole, type QuickRules, type Random } from './common.ts'

/*
 * Il pollaio: le galline entrano ed escono dalla casetta per due porte, una a sinistra e una a destra. Alla fine si dice
 * quante ce ne sono dentro. A ogni giro sono di più e più svelte; al primo sbaglio è finita.
 */

export const TURNS = 14
/** Dentro non ce ne stanno mai di più: si risponde con una cifra sola. */
export const ROOM = 9
/** Quanto cammina una gallina fuori dalla porta, e quanto è lunga. */
export const PATH = 44
export const HEN = 15

export const COOP_ACCURACY: AccuracyCurve = [
  [0, 0],
  [1, 10],
  [3, 38],
  [5, 66],
  [7, 85],
  [10, 100],
]

/** Entra, esce, arriva alla porta e torna indietro, si affaccia e rientra. */
export type Walk = 'entra' | 'esce' | 'ripensa' | 'affaccia'
/** at: lo scatto in cui è sulla porta; door: 0 sinistra, 1 destra. */
export type Hen = { at: number; door: 0 | 1; walk: Walk }
export type CoopTurn = { hens: Hen[]; ticks: number }
export type CoopData = { turns: CoopTurn[] }
export type CoopMove = { guesses: number[] }

/** Quanto è lunga la strada fatta in uno scatto. */
export const paceOf = (turn: number) => ease(0.6, 1.45, 7, turn)
const gapOf = (turn: number) => ease(60, 18, 5.5, turn)
const change = { entra: 1, esce: -1, ripensa: 0, affaccia: 0 } as const
export const insideOf = ({ hens }: CoopTurn) => sum(hens.map(({ walk }) => change[walk]))

function makeTurn(random: Random, turn: number): CoopTurn {
  const pace = paceOf(turn)
  const hens: Hen[] = []
  const count = 4 + Math.floor(turn * 1.5)
  // Due galline sulla stessa porta non si coprono mai; chi si ferma a ripensarci occupa la porta più a lungo.
  const busy = [0, 0]
  const hold = (walk: Walk) => (HEN * (walk === 'ripensa' || walk === 'affaccia' ? 1.9 : 1.15)) / pace
  let at = Math.ceil(PATH / pace)
  let inside = 0
  while (hens.length < count) {
    const left = count - hens.length
    const trick = turn > 0 && random() < Math.min(0.3, turn * 0.1)
    const leave = inside > 0 && (inside >= ROOM || random() < (inside > 5 ? 0.55 : 0.33))
    let walk: Walk = trick ? (inside > 0 && random() < 0.4 ? 'affaccia' : 'ripensa') : leave ? 'esce' : 'entra'
    // Alla fine dentro ne resta sempre almeno una.
    if (left === 1 && inside - (walk === 'esce' ? 1 : 0) < 1) walk = 'entra'
    const wait = hold(walk)
    let door = whole(random, 0, 1) as 0 | 1
    if (busy[door]! > at - wait * 0.5) door = (1 - door) as 0 | 1
    at = Math.max(at, Math.ceil(busy[door]! + wait * 0.5))
    hens.push({ at, door, walk })
    busy[door] = at + wait * 0.5
    inside += change[walk]
    // Dal terzo giro due alla volta, una per porta.
    if (turn < 2 || random() > 0.34) at += Math.round(gapOf(turn) * (0.8 + 0.4 * random()))
  }
  return { hens, ticks: Math.max(...hens.map((hen) => hen.at)) + Math.ceil((PATH + 4) / pace) }
}

export const coopRules: QuickRules<CoopData, CoopMove> = {
  limitMs: 240_000,
  generate: (random = Math.random) => ({ turns: Array.from({ length: TURNS }, (_, turn) => makeTurn(random, turn)) }),
  schema: z.strictObject({ guesses: z.array(z.int().min(0).max(ROOM)).max(TURNS) }),
  empty: { guesses: [] },
  /** I giri giusti di fila; a parità, chi con l'ultima risposta c'è andato più vicino. */
  count({ turns }, { guesses }) {
    const misses = guesses.map((guess, i) => Math.abs(guess - insideOf(turns[i]!)))
    const first = misses.findIndex((miss) => miss > 0)
    if (first >= 0 && first !== misses.length - 1) return null
    return first < 0 ? { score: misses.length, tiebreak: 0 } : { score: first, tiebreak: 0 - misses[first]! }
  },
  lasts: ({ turns }, { guesses }) => sum(guesses.map((_, i) => turns[i]!.ticks)) * TICK_MS,
  accuracy: (score) => curveAccuracy(COOP_ACCURACY, score),
  samples: ({ turns }) =>
    [7, 4, 2].map((right) => ({
      guesses: turns.slice(0, right + 1).map((turn, i) => (i < right ? insideOf(turn) : insideOf(turn) - 1)),
    })),
}
