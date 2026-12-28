import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { sum, whole, type QuickRules } from './common.ts'

/* Riflessi pronti: cinque volte si aspetta che il lampione si accenda, e si tocca il prima possibile. */

export const TRIES = 5
/** Chi tocca prima, o non tocca, si prende questo tempo. */
export const SLOW_MS = 1_000
/** Nessuno reagisce così in fretta: vuol dire che si è toccato a caso. */
export const HUMAN_MS = 100
/** Toccato prima della luce. */
export const EARLY = -1
/** Quanto si guarda il risultato prima della prova dopo. */
export const LOOK_MS = 1_100

/** Il punteggio è quanto manca a cinque secondi in tutto: 3.500 punti sono 300 ms di media. */
export const REACT_ACCURACY: AccuracyCurve = [
  [0, 0],
  [2_500, 30],
  [3_250, 60],
  [3_600, 85],
  [3_900, 100],
]

export type ReactData = { waits: number[] }
/** I ms di ogni prova, o EARLY. */
export type ReactMove = { times: number[] }

export const timeOf = (time: number) => (time === EARLY ? SLOW_MS : time)

export const reactRules: QuickRules<ReactData, ReactMove> = {
  limitMs: 60_000,
  generate: (random = Math.random) => ({ waits: Array.from({ length: TRIES }, () => whole(random, 1_300, 4_300)) }),
  schema: z.strictObject({ times: z.array(z.union([z.literal(EARLY), z.int().min(HUMAN_MS).max(SLOW_MS)])).max(TRIES) }),
  empty: { times: [] },
  count(_data, { times }) {
    const all = [...times.map(timeOf), ...Array<number>(TRIES - times.length).fill(SLOW_MS)]
    return { score: TRIES * SLOW_MS - sum(all), tiebreak: SLOW_MS - Math.min(...all) }
  },
  lasts: ({ waits }, { times }) => sum(times.map((time, i) => (time === EARLY ? 0 : waits[i]! + time))),
  accuracy: (score) => curveAccuracy(REACT_ACCURACY, score),
  samples: () => [
    { times: [240, 260, 231, 300, 275] },
    { times: [400, EARLY, 380, 350, 420] },
    { times: [EARLY, EARLY, 900, SLOW_MS, 610] },
  ],
}
