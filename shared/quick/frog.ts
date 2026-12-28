import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, ease, seconds, TICK_MS, type QuickRules } from './common.ts'

/*
 * Salto al millimetro: una ranocchia salta da una ninfea all'altra. Più si tiene premuto, più va lontano. Le ninfee
 * diventano più piccole e poi scivolano di lato. Le lunghezze sono in centesimi della larghezza dello schermo.
 */

/** Il salto più corto, e quanto si allunga a ogni scatto di carica. */
const SHORTEST = 20
const STRETCH = 1.25
export const MAX_HOLD = 84
/** Quanto si resta in aria. */
export const FLIGHT = 30
/** Dopo l'atterraggio lo stagno scorre, e non si può ancora caricare. */
export const SETTLE = 26
export const PADS = 80
export const FROG_TICKS = seconds(100)
/** Fin dove arrivano il cerchio al centro e quello di mezzo, in parti del raggio. */
export const RINGS = [0.28, 0.62]

export const FROG_ACCURACY: AccuracyCurve = [
  [0, 0],
  [8, 20],
  [20, 50],
  [38, 80],
  [60, 100],
]

/** Una ninfea: quanto è lontana, quanto è grande, quanto scivola di lato e in quanti scatti va e torna. */
export type Pad = { far: number; r: number; sway: number; period: number; from: number }
export type FrogData = { pads: Pad[] }
/** Ogni salto: gli scatti di attesa × 100 + quelli di carica. */
export type FrogMove = { jumps: number[] }

export const reachOf = (hold: number) => SHORTEST + STRETCH * Math.min(hold, MAX_HOLD)
/** Quanta carica serve per un salto lungo così. */
export const holdFor = (far: number) => (far - SHORTEST) / STRETCH
/** Dove sta la ninfea, di lato, `tick` scatti dopo che si è fermato lo stagno. */
export function driftOf({ sway, period, from }: Pad, tick: number) {
  const turn = (tick / period + from) % 1
  const t = turn < 0.5 ? turn * 2 : 2 - turn * 2
  return sway * (2 * (t * t * (3 - 2 * t)) - 1)
}

export type Hop = { points: number; off: [side: number, along: number]; reach: number; side: number }
export type Frog = { hops: Hop[]; points: number; neat: number; tick: number; over: boolean }
export const beginFrog = (): Frog => ({ hops: [], points: 0, neat: 0, tick: 0, over: false })

export function hop({ pads }: FrogData, w: Frog, wait: number, hold: number): Hop {
  const pad = pads[w.hops.length]!
  const land = wait + hold + FLIGHT
  const side = driftOf(pad, land)
  const reach = reachOf(hold)
  const off: [number, number] = [-side, reach - pad.far]
  const away = Math.sqrt(off[0] ** 2 + off[1] ** 2) / pad.r
  const points = away > 1 ? 0 : 1 + RINGS.filter((ring) => away <= ring).length
  const out: Hop = { points, off, reach, side }
  w.hops.push(out)
  w.points += points
  if (points === 3) w.neat++
  w.tick += land + SETTLE
  w.over = !points || w.hops.length === pads.length || w.tick >= FROG_TICKS
  return out
}

export function playFrog(data: FrogData, { jumps }: FrogMove): Frog | null {
  const w = beginFrog()
  for (const jump of jumps) {
    if (w.over) return null
    hop(data, w, Math.floor(jump / 100), jump % 100)
  }
  return w
}

export const frogRules: QuickRules<FrogData, FrogMove> = {
  limitMs: 120_000,
  generate(random = Math.random) {
    const pads = Array.from({ length: PADS }, (_, i): Pad => {
      const r = ease(15, 5, 9, i)
      const moves = i >= 4 && random() < 0.75
      return {
        far: Math.round(i ? between(random, 38, 92) : 55),
        r: Math.round(r * 10) / 10,
        sway: moves ? Math.round(ease(12, 30, 8, i - 4) * between(random, 0.8, 1)) : 0,
        period: Math.round(ease(200, 100, 12, i) * between(random, 0.9, 1.1)),
        from: Math.round(random() * 100) / 100,
      }
    })
    return { pads }
  },
  schema: z.strictObject({
    jumps: z
      .array(
        z
          .int()
          .min(0)
          .max(FROG_TICKS * 100 + 99),
      )
      .max(PADS)
      .refine((jumps) => jumps.every((jump) => jump % 100 <= MAX_HOLD)),
  }),
  empty: { jumps: [] },
  count(data, move) {
    const end = playFrog(data, move)
    return end && { score: end.points, tiebreak: end.hops.length }
  },
  // L'ultimo atterraggio non aspetta che lo stagno si fermi.
  lasts: (data, move) => Math.max(0, (playFrog(data, move)?.tick ?? Infinity) - SETTLE) * TICK_MS,
  accuracy: (score) => curveAccuracy(FROG_ACCURACY, score),
  samples: (data) => [aimFrog(data, () => 0.6, 26), aimFrog(data, (i) => ((i * 7) % 5) - 2 + i / 4, 40), { jumps: [600] }],
}

/** Chi aspetta la ninfea quando passa davanti; miss: di quanti scatti sbaglia la carica. Serve per i dati di prova. */
export function aimFrog(data: FrogData, miss: (i: number) => number, react: number): FrogMove {
  const w = beginFrog()
  const jumps: number[] = []
  while (!w.over) {
    const i = w.hops.length
    const pad = data.pads[i]!
    const hold = Math.max(0, Math.min(MAX_HOLD, Math.round(holdFor(pad.far) + miss(i))))
    let wait = react
    while (Math.abs(driftOf(pad, wait + hold + FLIGHT)) > pad.r * 0.2) wait++
    jumps.push(wait * 100 + hold)
    hop(data, w, wait, hold)
  }
  return { jumps }
}
