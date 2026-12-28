import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { shuffled, whole, type QuickRules, type Random } from './common.ts'

/* Conti al volo: dieci conti, quattro risposte. Vince chi ci mette meno; ogni sbaglio costa secondi. */

export const SUMS = 10
export const MATHS_LIMIT_MS = 90_000
/** Più di quanto fa guadagnare tirare a caso. */
export const WRONG_MS = 4_000
/** Un conto non fatto allo scadere del tempo. */
export const MISSING_MS = 10_000
const WORST_MS = MATHS_LIMIT_MS + SUMS * MISSING_MS
/** Fin qui il ritardo è la rete; oltre, vale l'orologio del server. */
const NETWORK_MS = 4_000

/** Il punteggio è quanto manca al tempo peggiore (190 secondi): 100 a 15 secondi, 60 a 40. */
export const MATHS_ACCURACY: AccuracyCurve = [
  [WORST_MS - 90_000, 0],
  [WORST_MS - 60_000, 30],
  [WORST_MS - 40_000, 60],
  [WORST_MS - 25_000, 85],
  [WORST_MS - 15_000, 100],
]

export type Sum = { text: string; options: number[]; right: number }
export type MathsData = { sums: Sum[] }
/** Le risposte scelte e i ms dall'inizio alla decima. */
export type MathsMove = { picks: number[]; ms: number }

const MINUS = '−'
/** Dal più facile al più difficile: due conti per tipo. */
const KINDS: ((random: Random) => [text: string, value: number])[] = [
  (r) => {
    const [a, b] = [whole(r, 3, 9), whole(r, 4, 9)]
    return [`${a} + ${b}`, a + b]
  },
  (r) => {
    const [a, b] = [whole(r, 11, 19), whole(r, 3, 9)]
    return [`${a} ${MINUS} ${b}`, a - b]
  },
  (r) => {
    const [a, b] = [whole(r, 3, 9), whole(r, 3, 9)]
    return [`${a} × ${b}`, a * b]
  },
  (r) => {
    const [a, b] = [whole(r, 14, 58), whole(r, 13, 37)]
    return r() < 0.5 ? [`${a} + ${b}`, a + b] : [`${a + b} ${MINUS} ${b}`, a]
  },
  (r) => {
    const [a, b, c] = [whole(r, 3, 9), whole(r, 3, 8), whole(r, 2, 9)]
    if (r() < 0.35) return [`${a * b} : ${b}`, a]
    return r() < 0.5 ? [`${a} × ${b} + ${c}`, a * b + c] : [`${a} × ${b} ${MINUS} ${c}`, a * b - c]
  },
]

function sumOf(kind: number, random: Random): Sum {
  const [text, value] = KINDS[kind]!(random)
  // Risposte sbagliate credibili: vicine, o con la stessa ultima cifra.
  const near = value > 20 ? [1, -1, 2, -2, 10, -10] : [1, -1, 2, -2, 3]
  const wrong = shuffled(
    random,
    near.map((d) => value + d).filter((n) => n >= 0),
  ).slice(0, 3)
  const options = shuffled(random, [value, ...wrong])
  return { text, options, right: options.indexOf(value) }
}

/** I ms che valgono: il tempo più le penalità. */
export function mathsTime({ sums }: MathsData, { picks, ms }: MathsMove) {
  const wrong = picks.filter((pick, i) => pick !== sums[i]!.right).length
  const missing = SUMS - picks.length
  return (missing ? MATHS_LIMIT_MS : ms) + wrong * WRONG_MS + missing * MISSING_MS
}

export const mathsRules: QuickRules<MathsData, MathsMove> = {
  limitMs: MATHS_LIMIT_MS,
  generate(random = Math.random) {
    const sums: Sum[] = []
    while (sums.length < SUMS) {
      const next = sumOf(Math.floor(sums.length / 2), random)
      if (!sums.some((s) => s.text === next.text)) sums.push(next)
    }
    return { sums }
  },
  schema: z.strictObject({ picks: z.array(z.int().min(0).max(3)).max(SUMS), ms: z.int().min(0).max(MATHS_LIMIT_MS) }),
  empty: { picks: [], ms: MATHS_LIMIT_MS },
  count(data, move) {
    if (move.ms < move.picks.length * 150) return null
    return { score: WORST_MS - mathsTime(data, move), tiebreak: move.picks.filter((pick, i) => pick === data.sums[i]!.right).length }
  },
  lasts: (_data, { ms }) => (ms === MATHS_LIMIT_MS ? 0 : ms),
  accuracy: (score) => curveAccuracy(MATHS_ACCURACY, score),
  stamp: (_data, move, elapsedMs) => ({ ...move, ms: Math.max(move.ms, Math.round(Math.min(elapsedMs, MATHS_LIMIT_MS) - NETWORK_MS)) }),
  samples: ({ sums }) => {
    const right = sums.map((s) => s.right)
    return [
      { picks: right, ms: 21_340 },
      { picks: right.map((pick, i) => (i % 4 ? pick : (pick + 1) % 4)), ms: 33_000 },
      { picks: right.slice(0, 4), ms: MATHS_LIMIT_MS },
    ]
  },
}
