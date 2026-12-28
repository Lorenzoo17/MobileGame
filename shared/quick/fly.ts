import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, ease, seconds, sum, TICK_MS, type QuickRules, type Random } from './common.ts'

/*
 * Acchiappa la mosca: vola a zig zag, e ogni volta che la si prende la prossima è più svelta. In giro ci sono anche
 * farfalle da non toccare. Il campo è largo 100 e alto TALL; i voli passano per i punti di una lista, in curve morbide.
 */

export const TALL = 120
export const FLY_TICKS = seconds(30)
/** Quanto lontano dalla mosca vale ancora il tocco. */
export const CATCH = 9.5
const BRUSH = 8
/** Fra una mosca e l'altra. */
export const AWAY = 28
/** Due tocchi più vicini di così non contano. */
export const TAP_GAP = 8
const MAX_TAPS = Math.ceil(FLY_TICKS / TAP_GAP)
export const FLY_POINTS = 10
export const MISS_POINTS = -5
export const FLUTTER_POINTS = -10
/** Quando arriva ogni farfalla. */
export const FLUTTERS = [seconds(4), seconds(11), seconds(19)]
const flySpeed = (caught: number) => ease(0.5, 2, 10, caught)
const FLUTTER_SPEED = 0.3

export const FLY_ACCURACY: AccuracyCurve = [
  [0, 0],
  [60, 20],
  [170, 55],
  [290, 85],
  [420, 100],
]

export type Point = [x: number, y: number]
export type FlyData = { path: Point[]; flutters: Point[][] }
/** Ogni tocco: gli scatti dal tocco prima, e dove, in decimi. */
export type FlyMove = { taps: [gap: number, x: number, y: number][] }

/** Dove si è lungo una lista di punti: leg è il tratto, at quanta parte se ne è fatta. */
export type Flight = { leg: number; at: number }
export function placeOn(path: readonly Point[], { leg, at }: Flight): Point {
  const p = (i: number) => path[(leg + i + path.length) % path.length]!
  const [a, b, c, d] = [p(-1), p(0), p(1), p(2)]
  const curve = (k: 0 | 1) =>
    0.5 *
    (2 * b[k] + (c[k] - a[k]) * at + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * at * at + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * at * at * at)
  return [curve(0), curve(1)]
}
function glide(path: readonly Point[], flight: Flight, speed: number) {
  const [a, b] = [path[flight.leg % path.length]!, path[(flight.leg + 1) % path.length]!]
  flight.at += speed / Math.max(5, Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2))
  if (flight.at >= 1) {
    flight.at -= 1
    flight.leg++
  }
}

export type Swat = 'mosca' | 'farfalla' | 'vuoto'
export type Fly = {
  tick: number
  fly: Flight
  /** Scatti prima che arrivi la prossima mosca; zero: è in volo. */
  away: number
  flutters: Flight[]
  caught: number
  brushed: number
  missed: number
  points: number
  over: boolean
}
export const beginFly = (): Fly => ({
  tick: 0,
  fly: { leg: 0, at: 0 },
  away: 0,
  flutters: FLUTTERS.map(() => ({ leg: 0, at: 0 })),
  caught: 0,
  brushed: 0,
  missed: 0,
  points: 0,
  over: false,
})
export const flutterOut = (w: Fly, i: number) => w.tick >= FLUTTERS[i]!

export function stepFly({ path, flutters }: FlyData, w: Fly) {
  if (w.over) return
  w.tick++
  if (w.away) w.away--
  else glide(path, w.fly, flySpeed(w.caught))
  for (const [i, flight] of w.flutters.entries()) if (flutterOut(w, i)) glide(flutters[i]!, flight, FLUTTER_SPEED)
  if (w.tick >= FLY_TICKS) w.over = true
}
const near = ([x, y]: Point, [a, b]: Point, reach: number) => (x - a) ** 2 + (y - b) ** 2 <= reach * reach

export function swat({ path, flutters }: FlyData, w: Fly, at: Point): Swat {
  const add = (points: number) => (w.points = Math.max(0, w.points + points))
  if (!w.away && near(placeOn(path, w.fly), at, CATCH)) {
    w.caught++
    add(FLY_POINTS)
    // La prossima entra da un'altra parte.
    w.fly = { leg: w.fly.leg + 3, at: 0 }
    w.away = AWAY
    return 'mosca'
  }
  if (w.flutters.some((flight, i) => flutterOut(w, i) && near(placeOn(flutters[i]!, flight), at, BRUSH))) {
    w.brushed++
    add(FLUTTER_POINTS)
    return 'farfalla'
  }
  w.missed++
  add(MISS_POINTS)
  return 'vuoto'
}

export function playFly(data: FlyData, { taps }: FlyMove): Fly | null {
  const w = beginFly()
  for (const [i, [gap, x, y]] of taps.entries()) {
    if (i && gap < TAP_GAP) return null
    for (let t = 0; t < gap; t++) stepFly(data, w)
    if (w.over) return null
    swat(data, w, [x / 10, y / 10])
  }
  return w
}

/** Punti sparsi nel campo, ognuno abbastanza lontano da quello prima. */
function wander(random: Random, count: number, step: number): Point[] {
  const out: Point[] = []
  while (out.length < count) {
    const next: Point = [Math.round(between(random, 12, 88)), Math.round(between(random, 12, TALL - 12))]
    const last = out.at(-1)
    if (!last || Math.hypot(next[0] - last[0], next[1] - last[1]) > step) out.push(next)
  }
  return out
}

export const flyRules: QuickRules<FlyData, FlyMove> = {
  limitMs: 45_000,
  generate: (random = Math.random) => ({ path: wander(random, 90, 22), flutters: FLUTTERS.map(() => wander(random, 14, 30)) }),
  schema: z.strictObject({
    taps: z
      .array(
        z.tuple([
          z.int().min(0).max(FLY_TICKS),
          z.int().min(0).max(1000),
          z
            .int()
            .min(0)
            .max(TALL * 10),
        ]),
      )
      .max(MAX_TAPS),
  }),
  empty: { taps: [] },
  count(data, move) {
    const end = playFly(data, move)
    return end && { score: end.points, tiebreak: end.caught }
  },
  lasts: (_data, { taps }) => sum(taps.map(([gap]) => gap)) * TICK_MS,
  accuracy: (score) => curveAccuracy(FLY_ACCURACY, score),
  samples: (data) => [aimFly(data, 48, () => 3), aimFly(data, 80, (i) => (i % 4 ? 5 : 14)), aimFly(data, 200, (i) => (i % 2 ? 4 : 20))],
}

/** Una mano che tocca la mosca ogni `every` scatti, sbagliando di `off`. Serve per i dati di prova. */
export function aimFly(data: FlyData, every: number, off: (i: number) => number): FlyMove {
  const w = beginFly()
  const taps: [number, number, number][] = []
  let gap = 0
  while (!w.over) {
    stepFly(data, w)
    if (++gap < every || w.away || w.over) continue
    const [x, y] = placeOn(data.path, w.fly)
    const at = (value: number, most: number) => Math.round(Math.max(0, Math.min(most, value)) * 10)
    const tap: [number, number, number] = [gap, at(x + off(taps.length), 100), at(y, TALL)]
    swat(data, w, [tap[1] / 10, tap[2] / 10])
    taps.push(tap)
    gap = 0
  }
  return { taps }
}
