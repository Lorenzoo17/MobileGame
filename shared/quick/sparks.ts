import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { ease, seconds, sum, TICK_MS, type QuickRules } from './common.ts'

/*
 * Positivo o negativo?: dalla macchina al centro escono scintille rosse e blu, e scendono verso il magnete. Il magnete
 * attira quelle del suo colore e respinge le altre; un tocco gli cambia colore. Le scintille buone vanno attirate, quelle
 * con le spine respinte. Conta il colore del magnete quando la scintilla ci arriva.
 */

export const SPARK_TICKS = seconds(100)
const SPARKS = 220
/** Dopo quanto arriva la prima. */
const FIRST = 150
/** Due tocchi più vicini di così contano uno. */
export const FLIP_GAP = 8
/** Un pelo in ritardo vale ancora. */
export const LATE = 3
/** Le prime sono tutte buone. */
export const CALM = 8

/** Quanti scatti fra una scintilla e l'altra, e quanti ne passa in volo. */
const gapOf = (n: number) => Math.round(ease(66, 23, 24, n))
export const flightOf = (n: number) => Math.round(ease(112, 56, 26, n))
/** Quando arriva al magnete ognuna. */
export const ARRIVALS = Array.from({ length: SPARKS }, () => 0)
for (let n = 0, at = FIRST; n < SPARKS; at += gapOf(n++)) ARRIVALS[n] = at

export const SPARKS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [6, 12],
  [20, 45],
  [45, 80],
  [85, 100],
]

/** Il colore: 0 rosso (+), 1 blu (−). */
export type Pole = 0 | 1
/** Ogni scintilla: il colore, più 2 se ha le spine. */
export type SparksData = { sparks: number[] }
/** I tocchi: quanti scatti dopo quello prima. */
export type SparksMove = { flips: number[] }

export const poleOf = (spark: number) => (spark % 2) as Pole
export const spiky = (spark: number) => spark >= 2
/** Di che colore deve essere il magnete. */
export const wantedPole = (spark: number) => (spiky(spark) ? 1 - poleOf(spark) : poleOf(spark)) as Pole

export type Sparks = { tick: number; pole: Pole; flipped: number; next: number; over: boolean }
export const beginSparks = (): Sparks => ({ tick: 0, pole: 0, flipped: -FLIP_GAP, next: 0, over: false })

export function flipPole(w: Sparks) {
  if (w.over || w.tick - w.flipped < FLIP_GAP) return false
  w.pole = (1 - w.pole) as Pole
  w.flipped = w.tick
  return true
}
/** Uno scatto. Dice com'è andata la scintilla appena arrivata, se ce n'è una. */
export function stepSparks({ sparks }: SparksData, w: Sparks): 'giusta' | 'sbagliata' | null {
  if (w.over) return null
  w.tick++
  if (w.tick >= SPARK_TICKS || w.next >= sparks.length) w.over = true
  if (w.tick !== ARRIVALS[w.next]! + LATE) return null
  const right = w.pole === wantedPole(sparks[w.next]!) || w.flipped >= ARRIVALS[w.next]!
  if (right) w.next++
  else w.over = true
  return right ? 'giusta' : 'sbagliata'
}

export function playSparks(data: SparksData, { flips }: SparksMove): Sparks | null {
  const w = beginSparks()
  for (const gap of flips) {
    for (let i = 0; i < gap; i++) stepSparks(data, w)
    if (!flipPole(w)) return null
  }
  while (!w.over) stepSparks(data, w)
  return w
}

export const sparksRules: QuickRules<SparksData, SparksMove> = {
  limitMs: 115_000,
  generate(random = Math.random) {
    const sparks: number[] = []
    // Il magnete parte rosso e la prima è blu: chi non fa niente non prende niente.
    let want = 1
    let same = 1
    for (let n = 0; n < SPARKS; n++) {
      if (n) {
        const change = same >= 3 || random() < 0.55
        same = change ? 1 : same + 1
        if (change) want = 1 - want
      }
      const thorns = n === CALM || (n > CALM && random() < 0.32)
      sparks.push(thorns ? 2 + (1 - want) : want)
    }
    return { sparks }
  },
  schema: z.strictObject({ flips: z.array(z.int().min(0).max(SPARK_TICKS)).max(Math.ceil(SPARK_TICKS / FLIP_GAP)) }),
  empty: { flips: [] },
  count(data, move) {
    const end = playSparks(data, move)
    return end && { score: end.next, tiebreak: end.tick }
  },
  lasts: (_data, { flips }) => sum(flips) * TICK_MS,
  accuracy: (score) => curveAccuracy(SPARKS_ACCURACY, score),
  samples: (data) => [aimSparks(data, 60), aimSparks(data, 24), aimSparks(data, 7)],
}

/** Una mano che cambia colore appena passata la scintilla prima, e sbaglia la numero `slip`. Serve per i dati di prova. */
export function aimSparks({ sparks }: SparksData, slip: number): SparksMove {
  const flips: number[] = []
  let pole: Pole = 0
  let last = 0
  for (let n = 0; n <= Math.min(slip, sparks.length - 1); n++) {
    const want = n === slip ? 1 - wantedPole(sparks[n]!) : wantedPole(sparks[n]!)
    if (want === pole) continue
    const at = n ? ARRIVALS[n - 1]! + LATE + 6 : 60
    flips.push(at - last)
    last = at
    pole = want as Pole
  }
  return { flips }
}
