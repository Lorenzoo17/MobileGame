import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { ease, seconds, sum, TICK_MS, whole, type QuickRules } from './common.ts'

/*
 * Spegni tutto: le lampadine del luna park si accendono una dopo l'altra, sempre più in fretta. Le gialle si spengono con
 * un tocco, le rosa con due, le azzurre tenendo premuto. Quando sono accese tutte insieme è finita.
 */

export const COLS = 4
export const ROWS = 4
export const CELLS = COLS * ROWS
export const BULB_TICKS = seconds(100)
const BULBS = 320
/** Per quanti scatti si tiene premuta una lampadina azzurra. */
export const HOLD = 30
/** Appena spenta, per un attimo i tocchi non la riaccendono. */
export const REST = 14
const FIRST = 70
/** Da quando arrivano quelle da due tocchi e quelle da tenere. */
export const PINK_FROM = 8
export const BLUE_FROM = 18
const gapOf = (n: number) => Math.round(ease(44, 13, 36, n))

export const BULBS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [12, 10],
  [45, 45],
  [85, 80],
  [140, 100],
]

/** Un tocco, due tocchi, tenere premuto. */
export type Kind = 0 | 1 | 2
/** Ogni lampadina che si accende: quale fra quelle spente, per tre, più come si spegne. */
export type BulbsData = { bulbs: number[] }
/** Ogni gesto: gli scatti da quello prima × 32 + la casella × 2 + 1 se il dito si alza. */
export type BulbsMove = { hands: number[] }

export type Bulb = {
  on: boolean
  kind: Kind
  /** I tocchi che mancano. */
  left: number
  /** Da che scatto è tenuta premuta; -1: nessun dito. */
  held: number
  /** Accesa per sbaglio da chi gioca: spegnerla non vale. */
  own: boolean
  /** Quando si è spenta l'ultima volta. */
  offAt: number
}
export type Bulbs = { tick: number; next: number; nextAt: number; cells: Bulb[]; lit: number; off: number; over: boolean }
export const beginBulbs = (): Bulbs => ({
  tick: 0,
  next: 0,
  nextAt: FIRST,
  cells: Array.from({ length: CELLS }, () => ({ on: false, kind: 0, left: 0, held: -1, own: false, offAt: -REST })),
  lit: 0,
  off: 0,
  over: false,
})

function light(w: Bulbs, bulb: Bulb, kind: Kind, own: boolean) {
  Object.assign(bulb, { on: true, kind, left: kind === 1 ? 2 : 1, own })
  if (++w.lit >= CELLS) w.over = true
}
function putOut(w: Bulbs, bulb: Bulb) {
  Object.assign(bulb, { on: false, held: -1, offAt: w.tick })
  w.lit--
  if (!bulb.own) w.off++
}

export type BulbNews = { cell: number; what: 'accesa' | 'spenta' }
export function stepBulbs({ bulbs }: BulbsData, w: Bulbs): BulbNews[] {
  if (w.over) return []
  w.tick++
  const news: BulbNews[] = []
  for (const [cell, bulb] of w.cells.entries()) {
    if (!bulb.on || bulb.kind !== 2 || bulb.held < 0 || w.tick - bulb.held < HOLD) continue
    putOut(w, bulb)
    news.push({ cell, what: 'spenta' })
  }
  if (w.tick >= w.nextAt && w.next < bulbs.length) {
    const dark = w.cells.flatMap((bulb, cell) => (bulb.on ? [] : [cell]))
    const code = bulbs[w.next]!
    const cell = dark[Math.floor(code / 3) % dark.length]!
    light(w, w.cells[cell]!, (code % 3) as Kind, false)
    news.push({ cell, what: 'accesa' })
    w.nextAt = w.tick + gapOf(w.next++)
  }
  if (w.tick >= BULB_TICKS) w.over = true
  return news
}
export type Touch = 'spenta' | 'mezza' | 'tieni' | 'sbaglio' | null
/** Il dito si appoggia su una lampadina. */
export function pressBulb(w: Bulbs, cell: number): Touch {
  const bulb = w.cells[cell]!
  if (w.over) return null
  if (!bulb.on) {
    if (w.tick - bulb.offAt < REST) return null
    light(w, bulb, 0, true)
    return 'sbaglio'
  }
  if (bulb.kind === 2) {
    bulb.held = w.tick
    return 'tieni'
  }
  if (--bulb.left > 0) return 'mezza'
  putOut(w, bulb)
  return 'spenta'
}
export function releaseBulb(w: Bulbs, cell: number) {
  if (w.over || w.cells[cell]!.held < 0) return false
  w.cells[cell]!.held = -1
  return true
}

export const codeOf = (gap: number, cell: number, up: boolean) => gap * 32 + cell * 2 + (up ? 1 : 0)
export function playBulbs(data: BulbsData, { hands }: BulbsMove): Bulbs | null {
  const w = beginBulbs()
  for (const code of hands) {
    for (let i = Math.floor(code / 32); i > 0; i--) stepBulbs(data, w)
    const cell = Math.floor((code % 32) / 2)
    if (w.over || !(code % 2 ? releaseBulb(w, cell) : pressBulb(w, cell))) return null
  }
  while (!w.over) stepBulbs(data, w)
  return w
}

export const bulbsRules: QuickRules<BulbsData, BulbsMove> = {
  limitMs: 115_000,
  generate: (random = Math.random) => ({
    bulbs: Array.from({ length: BULBS }, (_, n) => {
      const pink = n === PINK_FROM || (n > PINK_FROM && random() < 0.22)
      const blue = n === BLUE_FROM || (n > BLUE_FROM && !pink && random() < 0.2)
      return whole(random, 0, 99) * 3 + (blue ? 2 : pink ? 1 : 0)
    }),
  }),
  schema: z.strictObject({
    hands: z
      .array(
        z
          .int()
          .min(0)
          .max(BULB_TICKS * 32 + 31),
      )
      .max(1_500),
  }),
  empty: { hands: [] },
  count(data, move) {
    const end = playBulbs(data, move)
    return end && { score: end.off, tiebreak: end.tick }
  },
  lasts: (_data, { hands }) => sum(hands.map((code) => Math.floor(code / 32))) * TICK_MS,
  accuracy: (score) => curveAccuracy(BULBS_ACCURACY, score),
  samples: (data) => [aimBulbs(data, 18), aimBulbs(data, 24), aimBulbs(data, 34)],
}

/** Un dito solo che spegne quella accesa da più tempo, un gesto ogni `every` scatti. Serve per i dati di prova. */
export function aimBulbs(data: BulbsData, every: number): BulbsMove {
  const w = beginBulbs()
  const hands: number[] = []
  const queue: number[] = []
  let last = 0
  let free = 0
  let holding = -1
  while (!w.over) {
    for (const { cell, what } of stepBulbs(data, w)) {
      if (what === 'accesa') queue.push(cell)
      else {
        queue.splice(queue.indexOf(cell), 1)
        if (cell === holding) {
          holding = -1
          free = w.tick + every
        }
      }
    }
    if (w.over || holding >= 0 || w.tick < free || !queue.length) continue
    const cell = queue[0]!
    hands.push(codeOf(w.tick - last, cell, false))
    last = w.tick
    const what = pressBulb(w, cell)
    if (what === 'tieni') holding = cell
    if (what === 'spenta') queue.shift()
    free = w.tick + (what === 'mezza' ? 9 : every)
  }
  return { hands }
}
