import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, clamp, ease, seconds, TICK_MS, type QuickRules } from './common.ts'

/*
 * Non farlo cadere: un cubetto di ghiaccio su un vassoio che dondola da solo. Con il dito si inclina il vassoio dalla
 * parte opposta. Il ghiaccio si scioglie, e frena sempre meno. Il vassoio va da -1 a 1.
 */

/** Ogni quanti scatti si legge il dito. */
export const ICE_READ = 4
export const ICE_TICKS = seconds(90)
const STEPS = 100
/** Quanto inclina il dito tutto da una parte, e quanto dondola al massimo il vassoio. */
export const LEAN = 1.25
/** La zona al centro, dove i punti valgono doppio. */
export const HEART = 0.3
/** Quanti punti al secondo. */
export const ICE_RATE = 10
const PULL = 4.2
const frictionAt = (tick: number) => ease(2, 0.06, seconds(14), tick)

export const ICE_ACCURACY: AccuracyCurve = [
  [0, 0],
  [90, 5],
  [300, 45],
  [550, 75],
  [1_100, 100],
]

/** Il dondolio: ogni tappa dice in quanti scatti si arriva a quale pendenza. */
export type IceData = { sway: [ticks: number, lean: number][] }
/** Dov'è il dito a ogni lettura, come differenza dalla lettura prima. */
export type IceMove = { tilt: number[] }

export type Ice = {
  tick: number
  x: number
  speed: number
  /** L'inclinazione del vassoio, dondolio e dito insieme. */
  lean: number
  hand: number
  leg: number
  legTick: number
  heart: number
  over: boolean
}
export const beginIce = (): Ice => ({ tick: 0, x: 0, speed: 0, lean: 0, hand: 0, leg: 0, legTick: 0, heart: 0, over: false })
/** Il dito, da -1 a 1, nei passi che si mandano. */
export const readTilt = (at: number) => Math.round(clamp(at, -1, 1) * STEPS)
export const icePoints = (w: Ice) => Math.floor(((w.tick + w.heart) * ICE_RATE) / 60)

/** Un sessantesimo di secondo; target: dove sta il dito, in passi. */
export function stepIce({ sway }: IceData, w: Ice, target: number) {
  if (w.over) return
  w.tick++
  const [ticks, to] = sway[w.leg]!
  const from = w.leg ? sway[w.leg - 1]![1] : 0
  w.legTick++
  const t = w.legTick / ticks
  const swing = from + (to - from) * t * t * (3 - 2 * t)
  if (w.legTick === ticks) {
    w.leg++
    w.legTick = 0
  }
  w.hand += ((target / STEPS) * LEAN - w.hand) * 0.22
  w.lean = swing + w.hand
  w.speed += (PULL * w.lean) / 60
  w.speed *= 1 - frictionAt(w.tick) / 60
  w.x += w.speed / 60
  if (Math.abs(w.x) <= HEART) w.heart++
  if (Math.abs(w.x) >= 1 || w.tick >= ICE_TICKS) w.over = true
}

export function playIce(data: IceData, { tilt }: IceMove, watch?: (w: Ice) => void): Ice | null {
  const w = beginIce()
  let target = 0
  const step = () => {
    stepIce(data, w, target)
    watch?.(w)
  }
  for (const by of tilt) {
    if (w.over) return null
    target += by
    if (Math.abs(target) > STEPS) return null
    for (let i = 0; i < ICE_READ; i++) step()
  }
  while (!w.over) step()
  return w
}

export const iceRules: QuickRules<IceData, IceMove> = {
  limitMs: 110_000,
  generate(random = Math.random): IceData {
    const sway: [number, number][] = []
    let way = random() < 0.5 ? -1 : 1
    for (let at = 0; at < ICE_TICKS + 1;) {
      const ticks = Math.round(between(random, ease(75, 38, seconds(25), at), ease(110, 60, seconds(25), at)))
      sway.push([ticks, Math.round(way * ease(0.42, 1.15, seconds(24), at) * between(random, 0.55, 1) * 100) / 100])
      // Quasi sempre dall'altra parte, ma non si può contare a memoria.
      if (random() < 0.8) way = -way
      at += ticks
    }
    // Chi non fa niente cade quasi subito: si vede che bisogna muoversi.
    return playIce({ sway }, { tilt: [] })!.tick <= seconds(4) ? { sway } : iceRules.generate(random)
  },
  schema: z.strictObject({
    tilt: z
      .array(
        z
          .int()
          .min(-2 * STEPS)
          .max(2 * STEPS),
      )
      .max(ICE_TICKS / ICE_READ),
  }),
  empty: { tilt: [] },
  count(data, move) {
    const end = playIce(data, move)
    return end && { score: icePoints(end), tiebreak: end.tick }
  },
  lasts: (_data, { tilt }) => tilt.length * ICE_READ * TICK_MS,
  accuracy: (score) => curveAccuracy(ICE_ACCURACY, score),
  samples: (data) => [followIce(data, 1.6, 1.1), followIce(data, 1.3, 0.25), { tilt: [] }],
}

/** Una mano che riporta il cubetto al centro: quanto bada a dov'è e a quanto corre. Serve per i dati di prova. */
export function followIce(data: IceData, place: number, rush: number): IceMove {
  const w = beginIce()
  const tilt: number[] = []
  let target = 0
  while (!w.over) {
    const next = readTilt(-(w.x * place + w.speed * rush) / LEAN - (w.lean - w.hand) / LEAN / 2)
    tilt.push(next - target)
    target = next
    for (let i = 0; i < ICE_READ; i++) stepIce(data, w, target)
  }
  return { tilt }
}
