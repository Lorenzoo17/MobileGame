import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { sum, whole, type QuickRules, type Random } from './common.ts'

/* Quanto è lungo?: una figura si vede per due secondi, poi si rifà della stessa misura trascinando il dito. */

/** Il lato del foglio. */
export const SHEET = 1000
export const LOOK_AT_MS = 2_000
export const MEASURES = 5

/** Il punteggio è 100 meno lo sbaglio medio, in centesimi di punto. */
export const MEASURE_ACCURACY: AccuracyCurve = [
  [5_000, 0],
  [7_500, 25],
  [8_700, 60],
  [9_400, 85],
  [9_800, 100],
]

export type Kind = 'riga' | 'cerchio' | 'rettangolo' | 'angolo'
/** a: lunghezza, diametro, base o gradi; b: l'altezza del rettangolo. turn: come è girata la prima volta. */
export type Mark = { kind: Kind; a: number; b: number; turn: number }
export type MeasureData = { marks: Mark[] }
export type MeasureMove = { sizes: [a: number, b: number][] }

/** Di quanto si è sbagliato, in percentuale: mai più di 100. */
export function missBy({ kind, a, b }: Mark, [x, y]: readonly [number, number]) {
  const off = (got: number, real: number) => Math.min(100, (100 * Math.abs(got - real)) / real)
  return kind === 'rettangolo' ? (off(x, a) + off(y, b)) / 2 : off(x, a)
}

const side = (random: Random) => whole(random, 28, 78) * 10
const MAKE: Record<Kind, (random: Random) => Omit<Mark, 'kind'>> = {
  riga: (r) => ({ a: side(r), b: 0, turn: whole(r, -30, 30) }),
  cerchio: (r) => ({ a: side(r), b: 0, turn: 0 }),
  rettangolo: (r) => {
    const a = side(r)
    let b = side(r)
    // Non quasi quadrato: si vede subito quale lato è più lungo.
    while (Math.abs(a - b) < 120) b = side(r)
    return { a, b, turn: 0 }
  },
  angolo: (r) => ({ a: whole(r, 25, 155), b: 0, turn: whole(r, -40, 40) }),
}

export const measureRules: QuickRules<MeasureData, MeasureMove> = {
  limitMs: 90_000,
  generate(random = Math.random) {
    const marks = (['riga', 'cerchio', 'rettangolo', 'angolo', 'riga'] as const).map((kind) => ({ kind, ...MAKE[kind](random) }))
    // Le due righe sono ben diverse: la seconda non si rifà a memoria.
    while (Math.abs(marks[0]!.a - marks[4]!.a) < 100) marks[4] = { kind: 'riga', ...MAKE.riga(random) }
    return { marks }
  },
  schema: z.strictObject({ sizes: z.array(z.tuple([z.int().min(0).max(SHEET), z.int().min(0).max(SHEET)])).max(MEASURES) }),
  empty: { sizes: [] },
  count({ marks }, { sizes }) {
    const all = marks.map((mark, i) => (sizes[i] ? missBy(mark, sizes[i]) : 100))
    return { score: 10_000 - Math.round((sum(all) / MEASURES) * 100), tiebreak: 10_000 - Math.round(Math.min(...all) * 100) }
  },
  lasts: (_data, { sizes }) => sizes.length * LOOK_AT_MS,
  accuracy: (score) => curveAccuracy(MEASURE_ACCURACY, score),
  samples: ({ marks }) =>
    [0.03, 0.11, 0.3].map((off) => ({
      sizes: marks.map(({ a, b }, i): [number, number] => {
        const by = i % 2 ? 1 + off : 1 - off
        return [Math.min(SHEET, Math.round(a * by)), Math.min(SHEET, Math.round(b * by))]
      }),
    })),
}
