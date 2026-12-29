import { z } from 'zod'
import { clamp, type QuickRules } from './common.ts'

/*
 * Il cerchio perfetto: si disegna a mano libera, con un tratto solo. Tre prove, vale la migliore. Il foglio è largo
 * 1000; il telefono manda i punti del tratto e la percentuale la rifà il server.
 */

export const DRAWS = 3
export const SHEET = 1000
/** Quanti punti si mandano di ogni tratto, al massimo. */
export const POINTS = 90
/** Un tratto troppo corto o un cerchietto non valgono: si rifà. */
export const LEAST_POINTS = 14
export const LEAST_RADIUS = 130

export type Spot = [x: number, y: number]
export type CircleData = { draws: number }
export type CircleMove = { strokes: Spot[][] }

export type Mark = {
  x: number
  y: number
  r: number
  /** Le tre pagelle, da 0 a 100: rotondità, raggio sempre uguale, chiusura. */
  round: number
  even: number
  closed: number
  /** In centesimi di punto: 9673 = 96,73%. */
  score: number
}
const far = ([x, y]: Spot, [a, b]: Spot) => Math.sqrt((x - a) ** 2 + (y - b) ** 2)

/** Il cerchio che passa più vicino a tutti i punti. */
function fit(stroke: readonly Spot[]) {
  const n = stroke.length
  const mx = stroke.reduce((all, [x]) => all + x, 0) / n
  const my = stroke.reduce((all, [, y]) => all + y, 0) / n
  let [uu, vv, uv, uz, vz] = [0, 0, 0, 0, 0]
  for (const [x, y] of stroke) {
    const [u, v] = [x - mx, y - my]
    const z2 = u * u + v * v
    uu += u * u
    vv += v * v
    uv += u * v
    uz += u * z2
    vz += v * z2
  }
  const det = 2 * (uu * vv - uv * uv)
  if (Math.abs(det) < 1e-6) return null
  const [a, b] = [(uz * vv - vz * uv) / det, (vz * uu - uz * uv) / det]
  return { x: mx + a, y: my + b, r: Math.sqrt(a * a + b * b + (uu + vv) / n) }
}

/** Il voto di un tratto; null se è troppo corto o troppo piccolo per valere. */
export function markOf(stroke: readonly Spot[]): Mark | null {
  if (stroke.length < LEAST_POINTS) return null
  const circle = fit(stroke)
  if (!circle || circle.r < LEAST_RADIUS || circle.r > SHEET) return null
  const { x, y, r } = circle
  const radii = stroke.map((p) => far(p, [x, y]))
  const mean = radii.reduce((all, one) => all + one, 0) / radii.length
  const off = Math.sqrt(radii.reduce((all, one) => all + (one - mean) ** 2, 0) / radii.length) / mean
  // Quanto giro si è fatto: 1 è un giro intero, e tornare indietro toglie.
  let turned = 0
  for (let i = 1; i < stroke.length; i++) {
    const [a, b] = [stroke[i - 1]!, stroke[i]!]
    turned += Math.atan2((a[0] - x) * (b[1] - y) - (a[1] - y) * (b[0] - x), (a[0] - x) * (b[0] - x) + (a[1] - y) * (b[1] - y))
  }
  const laps = Math.abs(turned) / (2 * Math.PI)
  const gap = far(stroke[0]!, stroke.at(-1)!) / r
  const wide = (Math.max(...radii) - Math.min(...radii)) / mean
  const round = clamp(100 - 110 * wide, 0, 100)
  const even = clamp(100 - 420 * off, 0, 100)
  const closed = clamp(100 - 90 * gap - 180 * Math.max(0, Math.abs(laps - 1) - 0.06), 0, 100)
  // Mezzo giro non è un cerchio, per quanto sia regolare.
  const whole = clamp((laps - 0.5) / 0.4, 0, 1)
  return { x, y, r, round, even, closed, score: Math.round((30 * round + 50 * even + 20 * closed) * whole) }
}
export const marksOf = ({ strokes }: CircleMove) => strokes.map(markOf)
export const bestOf = (marks: readonly (Mark | null)[]) => Math.max(0, ...marks.map((mark) => mark?.score ?? 0))

/** Il tratto del dito in pochi punti, tutti alla stessa distanza: così andare piano o svelti non cambia niente. */
export function tidy(raw: readonly Spot[]): Spot[] {
  const long = raw.reduce((all, p, i) => all + (i ? far(raw[i - 1]!, p) : 0), 0)
  const step = Math.max(12, long / (POINTS - 3))
  const out: Spot[] = raw.length ? [[Math.round(raw[0]![0]), Math.round(raw[0]![1])]] : []
  let owed = 0
  for (let i = 1; i < raw.length; i++) {
    const [a, b] = [raw[i - 1]!, raw[i]!]
    const size = far(a, b)
    for (owed += size; owed >= step; owed -= step) {
      const t = size ? 1 - (owed - step) / size : 1
      out.push([Math.round(a[0] + (b[0] - a[0]) * t), Math.round(a[1] + (b[1] - a[1]) * t)])
    }
  }
  // L'ultimo punto è dove il dito si è alzato: conta per vedere se il cerchio è chiuso.
  const end = raw.at(-1)
  if (end && owed > step * 0.2) out.push([Math.round(end[0]), Math.round(end[1])])
  return out.slice(0, POINTS)
}

const spot = z
  .int()
  .min(-SHEET)
  .max(2 * SHEET)
export const circleRules: QuickRules<CircleData, CircleMove> = {
  limitMs: 75_000,
  generate: () => ({ draws: DRAWS }),
  schema: z.strictObject({ strokes: z.array(z.array(z.tuple([spot, spot])).max(POINTS)).max(DRAWS) }),
  empty: { strokes: [] },
  count(_data, move) {
    const marks = marksOf(move)
    if (marks.includes(null)) return null
    const best = bestOf(marks)
    return { score: best, tiebreak: marks.reduce((all, mark) => all + mark!.score, 0) - best }
  },
  lasts: (_data, { strokes }) => strokes.length * 400,
  // La percentuale che si legge è già la precisione.
  accuracy: (score) => Math.floor(score / 100),
  samples: () => [
    { strokes: [wobbly(0.05, 0.1), wobbly(0.02, 0.03), wobbly(0.04, 0)] },
    { strokes: [wobbly(0.07, 0.2), wobbly(0.05, 0.12), wobbly(0.09, 0)] },
    { strokes: [wobbly(0.14, 0.4)] },
  ],
}

/** Un cerchio fatto a mano: di quanto ondeggia il raggio, e quanto manca a chiuderlo (in radianti). Per i dati di prova. */
export function wobbly(wave: number, open: number, turn = 0): Spot[] {
  const raw: Spot[] = []
  for (let i = 0; i <= 120; i++) {
    const a = turn + ((2 * Math.PI - open) * i) / 120
    const r = 300 * (1 + wave * Math.sin(2 * a + 0.6) + wave * 0.4 * Math.sin(5 * a))
    raw.push([500 + r * Math.cos(a), 500 + r * Math.sin(a)])
  }
  return tidy(raw)
}
