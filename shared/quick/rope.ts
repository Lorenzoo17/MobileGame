import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, ease, sum, TICK_MS, type QuickRules } from './common.ts'

/*
 * Salta la corda: la corda gira e passa sotto i piedi a scatti già decisi; ogni tocco è un salto. Se quando passa si è a
 * terra (o quasi) si inciampa, ed è finita. Gira sempre più svelta, e ogni pochi giri cambia ritmo.
 */

/** Quanti scatti dura un salto. */
export const AIR = 27
export const TURNS = 200
/** Quanto bisogna essere staccati da terra, in scatti dopo lo stacco e prima di toccare: cresce con la velocità. */
export const edgeOf = (n: number) => Math.round(ease(3, 9, 24, n))

export const ROPE_ACCURACY: AccuracyCurve = [
  [0, 0],
  [8, 20],
  [28, 55],
  [60, 85],
  [110, 100],
]

/** Gli scatti fra un passaggio e l'altro: il primo dà il tempo di guardare. */
export type RopeData = { turns: number[] }
/** Gli scatti fra un salto e l'altro. */
export type RopeMove = { jumps: number[] }

export type Rope = {
  /** Passaggi saltati. */
  score: number
  /** Quanto si era lontani dal punto più alto, in tutto. */
  off: number
  /** Lo scatto dell'inciampo. */
  end: number
  /** Gli scatti in cui è cominciato ogni salto. */
  jumps: number[]
}

/** Gli scatti di ogni passaggio, contati dall'inizio. */
export function passesOf({ turns }: RopeData): number[] {
  let at = 0
  return turns.map((gap) => (at += gap))
}
/** Quanto si è alti (0-1) a tanti scatti dallo stacco. */
export const lift = (ticks: number) => (ticks <= 0 || ticks >= AIR ? 0 : (4 * ticks * (AIR - ticks)) / (AIR * AIR))
/** Si passa la corda numero n se il salto è cominciato da tanti scatti. */
export const clears = (n: number, ticks: number) => ticks >= edgeOf(n) && ticks <= AIR - edgeOf(n)

export function playRope(data: RopeData, { jumps }: RopeMove): Rope | null {
  const passes = passesOf(data)
  const starts: number[] = []
  let at = 0
  for (const [i, gap] of jumps.entries()) {
    // Non si salta mentre si è in aria.
    if (i && gap < AIR) return null
    at += gap
    starts.push(at)
  }
  let off = 0
  let j = 0
  for (const [n, pass] of passes.entries()) {
    while (j + 1 < starts.length && starts[j + 1]! <= pass) j++
    const since = starts.length && starts[j]! <= pass ? pass - starts[j]! : Infinity
    if (!clears(n, since)) return starts.length && starts.at(-1)! > pass ? null : { score: n, off, end: pass, jumps: starts }
    off += Math.abs(since - AIR / 2)
  }
  return { score: passes.length, off, end: passes.at(-1)!, jumps: starts }
}

export const ropeRules: QuickRules<RopeData, RopeMove> = {
  limitMs: 180_000,
  generate(random = Math.random) {
    const turns = [150]
    let pace = 1
    let left = 6
    while (turns.length < TURNS) {
      const n = turns.length
      if (!left--) {
        // Cambia ritmo: più svelta o più lenta, mai uguale a prima, e per qualche giro resta così.
        pace = pace > 1 ? between(random, 0.84, 0.93) : between(random, 1.06, 1.22)
        left = Math.floor(between(random, 3, 7))
      }
      turns.push(Math.max(AIR + 2, Math.round(ease(68, 33, 30, n) * pace)))
    }
    return { turns }
  },
  schema: z.strictObject({ jumps: z.array(z.int().min(0).max(10_800)).max(TURNS * 2) }),
  empty: { jumps: [] },
  count(data, move) {
    const end = playRope(data, move)
    return end && { score: end.score, tiebreak: end.score ? -Math.round((100 * end.off) / end.score) : 0 }
  },
  lasts: (_data, { jumps }) => sum(jumps) * TICK_MS,
  accuracy: (score) => curveAccuracy(ROPE_ACCURACY, score),
  samples: (data) => [aimRope(data, 40, () => 0), aimRope(data, 12, (n) => (n % 2 ? 3 : -3)), { jumps: [100] }],
}

/** Chi salta sbagliando ogni volta di tanti scatti, fino al passaggio `max`. */
export function aimRope(data: RopeData, max: number, miss: (n: number) => number): RopeMove {
  const jumps: number[] = []
  let last = 0
  for (const [n, pass] of passesOf(data).entries()) {
    if (n >= max) break
    const wanted = Math.round(pass - AIR / 2 + miss(n))
    const at = jumps.length ? Math.max(wanted, last + AIR) : wanted
    if (at > pass) break
    jumps.push(at - last)
    last = at
    if (!clears(n, pass - at)) break
  }
  return { jumps }
}
