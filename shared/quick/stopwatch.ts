import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { sum, whole, type QuickRules } from './common.ts'

/* Tempo scaduto: si ferma il cronometro a un tempo preciso, ma dopo il primo secondo i numeri spariscono. */

/** Per quanto si vedono i numeri. */
export const SHOW_MS = 1_000
/** Lo sbaglio più grande che conta: chi va oltre è fermato da solo. */
export const WORST_MISS_MS = 3_000
export const STOPS = 3
/** Quanto si guarda il risultato prima della prova dopo. */
export const STOP_LOOK_MS = 1_800
export const MIN_STOP_MS = 100

/** Il punteggio è quanto manca allo sbaglio peggiore (9 secondi in tutto): 8.400 punti sono 0,6 secondi di errore. */
export const STOPWATCH_ACCURACY: AccuracyCurve = [
  [0, 0],
  [6_000, 20],
  [7_500, 45],
  [8_300, 70],
  [8_700, 90],
  [8_910, 100],
]

export type StopwatchData = { targets: number[] }
/** I ms a cui si è fermato ogni cronometro. */
export type StopwatchMove = { stops: number[] }

export const missOf = (target: number, stop: number) => Math.min(WORST_MISS_MS, Math.abs(stop - target))
const misses = ({ targets }: StopwatchData, { stops }: StopwatchMove) =>
  targets.map((target, i) => (stops[i] === undefined ? WORST_MISS_MS : missOf(target, stops[i])))

export const stopwatchRules: QuickRules<StopwatchData, StopwatchMove> = {
  limitMs: 75_000,
  // Il primo è sempre di 5 secondi; poi uno più corto e uno più lungo, a passi di mezzo secondo.
  generate: (random = Math.random) => ({ targets: [5_000, whole(random, 5, 8) * 500, whole(random, 12, 16) * 500] }),
  schema: z.strictObject({ stops: z.array(z.int().min(MIN_STOP_MS).max(20_000)).max(STOPS) }),
  empty: { stops: [] },
  count(data, move) {
    if (move.stops.some((stop, i) => stop > data.targets[i]! + WORST_MISS_MS)) return null
    const all = misses(data, move)
    return { score: STOPS * WORST_MISS_MS - sum(all), tiebreak: WORST_MISS_MS - Math.min(...all) }
  },
  lasts: (_data, { stops }) => sum(stops),
  accuracy: (score) => curveAccuracy(STOPWATCH_ACCURACY, score),
  samples: ({ targets }) => [
    { stops: targets.map((t, i) => t + [60, -110, 140][i]!) },
    { stops: targets.map((t, i) => t + [-420, 350, 800][i]!) },
    { stops: [targets[0]! - 1_900] },
  ],
}
