import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import type { Dir } from './arrows.ts'
import { TICK_MS, whole, type QuickRules } from './common.ts'

/* Il serpentone: si guida il serpente a mangiare caramelle. Ogni caramella lo allunga e lo fa andare più svelto. */

export const COLS = 11
export const ROWS = 13
const CELLS = COLS * ROWS
const FIRST = 4
/** Di quanto si allunga a ogni caramella. */
export const GROW = 2
export const SNAKE_STEPS = 2_600
/** Quanti scatti dura un passo: sempre meno. */
export const paceOf = (eaten: number) => Math.max(5, 10 - Math.floor((eaten + 1) / 4))

export const SNAKE_ACCURACY: AccuracyCurve = [
  [0, 0],
  [4, 20],
  [14, 55],
  [28, 85],
  [45, 100],
]

/** Dove spunta ogni caramella, come posto fra le caselle libere. */
export type SnakeData = { sweets: number[] }
/** Le curve: i passi dalla curva prima × 4 + la direzione. steps: quanti passi in tutto. */
export type SnakeMove = { turns: number[]; steps: number }

export type Snake = {
  steps: number
  /** Le caselle, dalla testa alla coda. */
  body: number[]
  dir: Dir
  /** Quanto deve ancora allungarsi. */
  more: number
  eaten: number
  sweet: number
  over: 'muro' | 'coda' | 'pieno' | 'tempo' | null
}

const STEP: Record<Dir, [number, number]> = { 0: [0, -1], 1: [1, 0], 2: [0, 1], 3: [-1, 0] }
export const cellOf = (x: number, y: number) => y * COLS + x
export const xyOf = (cell: number): [number, number] => [cell % COLS, Math.floor(cell / COLS)]
/** La casella dopo in quella direzione; null fuori dal prato. */
export function ahead(cell: number, dir: Dir): number | null {
  const [x, y] = xyOf(cell)
  const [nx, ny] = [x + STEP[dir][0], y + STEP[dir][1]]
  return nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS ? null : cellOf(nx, ny)
}
function sweetFor({ sweets }: SnakeData, body: number[], n: number) {
  const free = Array.from({ length: CELLS }, (_, i) => i).filter((cell) => !body.includes(cell))
  return free.length ? free[sweets[n % sweets.length]! % free.length]! : -1
}

export function beginSnake(data: SnakeData): Snake {
  const y = Math.floor(ROWS / 2)
  const body = Array.from({ length: FIRST }, (_, i) => cellOf(FIRST - i, y))
  return { steps: 0, body, dir: 1, more: 0, eaten: 0, sweet: sweetFor(data, body, 0), over: null }
}

export const canTurn = (from: Dir, to: Dir) => from % 2 !== to % 2

/** Un passo; turn è la curva da fare prima di muoversi. */
export function stepSnake(data: SnakeData, w: Snake, turn: Dir | null) {
  if (w.over) return
  if (turn !== null && canTurn(w.dir, turn)) w.dir = turn
  w.steps++
  const next = ahead(w.body[0]!, w.dir)
  if (next === null) {
    w.over = 'muro'
    return
  }
  // La coda si sposta insieme alla testa: la sua casella è libera, se il serpente non si sta allungando.
  const solid = w.more ? w.body : w.body.slice(0, -1)
  if (solid.includes(next)) {
    w.over = 'coda'
    return
  }
  w.body.unshift(next)
  if (w.more) w.more--
  else w.body.pop()
  if (next === w.sweet) {
    w.eaten++
    w.more += GROW
    w.sweet = sweetFor(data, w.body, w.eaten)
    if (w.sweet < 0) w.over = 'pieno'
  }
  if (!w.over && w.steps >= SNAKE_STEPS) w.over = 'tempo'
}

export function playSnake(data: SnakeData, { turns, steps }: SnakeMove, watch?: (w: Snake, ticks: number) => void): Snake | null {
  const w = beginSnake(data)
  let next = 0
  let at = turns.length ? Math.floor(turns[0]! / 4) : Infinity
  while (w.steps < steps) {
    if (w.over) return null
    let turn: Dir | null = null
    if (w.steps === at) {
      turn = (turns[next]! % 4) as Dir
      next++
      const gap = next < turns.length ? Math.floor(turns[next]! / 4) : Infinity
      if (gap === 0) return null
      at += gap
    }
    const pace = paceOf(w.eaten)
    stepSnake(data, w, turn)
    watch?.(w, pace)
  }
  return next === turns.length ? w : null
}

export const snakeRules: QuickRules<SnakeData, SnakeMove> = {
  limitMs: 300_000,
  generate: (random = Math.random) => ({ sweets: Array.from({ length: 80 }, () => whole(random, 0, 9_999)) }),
  schema: z.strictObject({
    turns: z
      .array(
        z
          .int()
          .min(0)
          .max(SNAKE_STEPS * 4 + 3),
      )
      .max(1_500),
    steps: z.int().min(0).max(SNAKE_STEPS),
  }),
  empty: { turns: [], steps: 0 },
  count(data, move) {
    const end = playSnake(data, move)
    return end && { score: end.eaten, tiebreak: 0 - end.steps }
  },
  lasts(data, move) {
    let ticks = 0
    playSnake(data, move, (_w, pace) => (ticks += pace))
    return ticks * TICK_MS
  },
  accuracy: (score) => curveAccuracy(SNAKE_ACCURACY, score),
  samples: (data) => [huntSnake(data, 30), huntSnake(data, 9), { turns: [], steps: 7 }],
}

/** Chi va dritto alla caramella, girando dove c'è più posto. room 0: non guarda dove si chiude. */
export function huntSnake(data: SnakeData, sweets: number, careful = true): SnakeMove {
  const w = beginSnake(data)
  const turns: number[] = []
  let last = 0
  const roomFrom = (from: number) => {
    const seen = new Set([...w.body, from])
    const todo = [from]
    for (let cell = todo.pop(); cell !== undefined; cell = todo.pop())
      for (const dir of [0, 1, 2, 3] as const) {
        const next = ahead(cell, dir)
        if (next !== null && !seen.has(next)) {
          seen.add(next)
          todo.push(next)
        }
      }
    return seen.size - w.body.length
  }
  while (!w.over && w.eaten < sweets && w.steps < SNAKE_STEPS - 1) {
    const [sx, sy] = xyOf(w.sweet)
    const ways = ([0, 1, 2, 3] as const)
      .filter((dir) => dir === w.dir || canTurn(w.dir, dir))
      .flatMap((dir) => {
        const next = ahead(w.body[0]!, dir)
        if (next === null || w.body.includes(next)) return []
        const [x, y] = xyOf(next)
        const tight = careful && roomFrom(next) < w.body.length ? 100 - roomFrom(next) / 10 : 0
        return [{ dir, cost: Math.abs(x - sx) + Math.abs(y - sy) + tight }]
      })
      .sort((a, b) => a.cost - b.cost)
    const dir = ways[0]?.dir ?? w.dir
    const turn = dir === w.dir ? null : dir
    if (turn !== null) {
      turns.push((w.steps - last) * 4 + turn)
      last = w.steps
    }
    stepSnake(data, w, turn)
  }
  return { turns, steps: w.steps }
}
