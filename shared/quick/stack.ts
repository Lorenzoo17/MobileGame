import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { ease, sum, TICK_MS, type QuickRules } from './common.ts'

/*
 * Blocco su blocco: ogni blocco scorre avanti e indietro sopra la torre, una volta da un lato e una volta dall'altro.
 * Al tocco si ferma: quello che sporge si taglia via. Quando non ne resta niente la torre è finita.
 */

export const SIDE = 100
/** Da dove parte ogni blocco, e fin dove arriva dall'altra parte. */
export const SWING = 135
/** Quanto si può sbagliare e fare centro lo stesso. */
export const NEAT = 3.5
/** Dopo tanti centri di fila il blocco torna più grande. */
export const ROW = 4
const GROW = 9
/** La pausa fra un blocco e il successivo. */
export const PAUSE = 14
const MAX_BLOCKS = 250
/** Quanto scorre un blocco a ogni scatto. */
export const slide = (n: number) => ease(1.7, 4.4, 22, n)

export const STACK_ACCURACY: AccuracyCurve = [
  [0, 0],
  [8, 15],
  [20, 45],
  [34, 75],
  [48, 90],
  [75, 100],
]

export type StackData = { hue: number }
/** Quanti scatti è rimasto in moto ogni blocco prima del tocco. */
export type StackMove = { taps: number[] }

export type Block = { x: number; z: number; w: number; d: number }
export type Scrap = Block & { n: number; axis: 'x' | 'z'; side: number }
export type Stack = {
  blocks: Block[]
  /** L'ultimo pezzo tagliato. */
  scrap: Scrap | null
  /** Centri di fila. */
  row: number
  neat: boolean
  over: boolean
}
export const beginStack = (): Stack => ({ blocks: [{ x: 0, z: 0, w: SIDE, d: SIDE }], scrap: null, row: 0, neat: false, over: false })
export const axisOf = (n: number): 'x' | 'z' => (n % 2 ? 'x' : 'z')

/** Dove sta il blocco numero n (da 1) dopo tanti scatti, rispetto al centro della torre. */
export function slideAt(n: number, ticks: number) {
  const far = (ticks * slide(n)) % (4 * SWING)
  return far < 2 * SWING ? far - SWING : 3 * SWING - far
}

/** Il blocco che sta scorrendo. */
export function movingBlock({ blocks }: Stack, ticks: number): Block {
  const top = blocks.at(-1)!
  return { ...top, [axisOf(blocks.length)]: slideAt(blocks.length, ticks) }
}

export function dropBlock(w: Stack, ticks: number) {
  const top = w.blocks.at(-1)!
  const n = w.blocks.length
  const axis = axisOf(n)
  const long = axis === 'x' ? 'w' : 'd'
  const off = slideAt(n, ticks) - top[axis]
  w.scrap = null
  w.neat = Math.abs(off) <= NEAT
  if (w.neat) {
    w.row++
    const next = { ...top }
    if (w.row >= ROW) next[long] = Math.min(SIDE, next[long] + GROW)
    w.blocks.push(next)
    return
  }
  w.row = 0
  const left = top[long] - Math.abs(off)
  const side = Math.sign(off)
  if (left <= 0) {
    w.scrap = { ...top, [axis]: top[axis] + off, n, axis, side }
    w.over = true
    return
  }
  w.blocks.push({ ...top, [axis]: top[axis] + off / 2, [long]: left })
  w.scrap = { ...top, [axis]: top[axis] + off / 2 + (side * top[long]) / 2, [long]: Math.abs(off), n, axis, side }
  if (w.blocks.length > MAX_BLOCKS) w.over = true
}

export function playStack({ taps }: StackMove): Stack | null {
  const w = beginStack()
  for (const ticks of taps) {
    if (w.over) return null
    dropBlock(w, ticks)
  }
  return w
}
export const heightOf = (w: Stack) => w.blocks.length - 1

export const stackRules: QuickRules<StackData, StackMove> = {
  limitMs: 300_000,
  generate: (random = Math.random) => ({ hue: Math.floor(random() * 360) }),
  schema: z.strictObject({ taps: z.array(z.int().min(0).max(18_000)).max(MAX_BLOCKS + 1) }),
  empty: { taps: [] },
  count(_data, move) {
    const end = playStack(move)
    if (!end) return null
    const top = end.blocks.at(-1)!
    return { score: heightOf(end), tiebreak: Math.round(top.w * top.d) }
  },
  lasts: (_data, { taps }) => (sum(taps) + Math.max(0, taps.length - 1) * PAUSE) * TICK_MS,
  accuracy: (score) => curveAccuracy(STACK_ACCURACY, score),
  samples: () => [2, 7, 16].map((off) => aimStack(() => off)),
}

/** Chi sbaglia ogni blocco di tanto: per i dati di prova e per misurare la difficoltà. */
export function aimStack(miss: (n: number) => number, max = 120): StackMove {
  const w = beginStack()
  const taps: number[] = []
  while (!w.over && taps.length < max) {
    const n = w.blocks.length
    const top = w.blocks.at(-1)!
    taps.push(Math.max(0, Math.round((top[axisOf(n)] + SWING + miss(n)) / slide(n))))
    dropBlock(w, taps.at(-1)!)
  }
  return { taps }
}
