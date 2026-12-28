import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, shuffled, type QuickRules } from './common.ts'

/* Uno dopo l'altro: venti palloncini numerati da scoppiare in ordine. Vince chi ci mette meno; ogni sbaglio costa. */

export const BALLOONS = 20
export const COLUMNS = 4
export const LINES = 5
export const ORDER_LIMIT_MS = 90_000
export const SLIP_MS = 2_000
/** Un palloncino ancora intero allo scadere del tempo. */
export const LEFT_MS = 5_000
export const ORDER_WORST_MS = ORDER_LIMIT_MS + BALLOONS * LEFT_MS
/** Fin qui il ritardo è la rete; oltre, vale l'orologio del server. */
const NETWORK_MS = 4_000
/** Nessuno trova e tocca un palloncino così in fretta, ogni volta. */
const FASTEST_MS = 120

export const ORDER_ACCURACY: AccuracyCurve = [
  [ORDER_WORST_MS - 85_000, 0],
  [ORDER_WORST_MS - 50_000, 30],
  [ORDER_WORST_MS - 32_000, 60],
  [ORDER_WORST_MS - 20_000, 85],
  [ORDER_WORST_MS - 13_000, 100],
]

/** Dove sta ogni palloncino, dall'1 al 20, in millesimi del campo. */
export type OrderData = { spots: [x: number, y: number][] }
/** Quanti palloncini scoppiati, quanti tocchi sbagliati, e i ms dall'inizio all'ultimo. */
export type OrderMove = { popped: number; wrong: number; ms: number }

export const orderTime = ({ popped, wrong, ms }: OrderMove) =>
  (popped === BALLOONS ? ms : ORDER_LIMIT_MS) + wrong * SLIP_MS + (BALLOONS - popped) * LEFT_MS

export const orderRules: QuickRules<OrderData, OrderMove> = {
  limitMs: ORDER_LIMIT_MS,
  generate(random = Math.random) {
    // Una casella a testa, spostato un po': sembrano a caso, ma non si coprono.
    const spots = Array.from({ length: BALLOONS }, (_, i): [number, number] => {
      const [column, line] = [i % COLUMNS, Math.floor(i / COLUMNS)]
      return [
        Math.round(((column + 0.5) * 1000) / COLUMNS + between(random, -36, 36)),
        Math.round(((line + 0.5) * 1000) / LINES + between(random, -24, 24)),
      ]
    })
    return { spots: shuffled(random, spots) }
  },
  schema: z.strictObject({
    popped: z.int().min(0).max(BALLOONS),
    wrong: z.int().min(0).max(500),
    ms: z.int().min(0).max(ORDER_LIMIT_MS),
  }),
  empty: { popped: 0, wrong: 0, ms: ORDER_LIMIT_MS },
  count(_data, move) {
    if (move.ms < move.popped * FASTEST_MS) return null
    return { score: Math.max(0, ORDER_WORST_MS - orderTime(move)), tiebreak: 0 - move.wrong }
  },
  lasts: (_data, { ms }) => (ms === ORDER_LIMIT_MS ? 0 : ms),
  accuracy: (score) => curveAccuracy(ORDER_ACCURACY, score),
  stamp: (_data, move, elapsedMs) => ({ ...move, ms: Math.max(move.ms, Math.round(Math.min(elapsedMs, ORDER_LIMIT_MS) - NETWORK_MS)) }),
  samples: () => [
    { popped: BALLOONS, wrong: 0, ms: 17_250 },
    { popped: BALLOONS, wrong: 3, ms: 31_400 },
    { popped: 8, wrong: 5, ms: ORDER_LIMIT_MS },
  ],
}
