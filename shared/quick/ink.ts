import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { whole, type QuickRules } from './common.ts'

/*
 * Il colore bugiardo: il nome di un colore scritto con l'inchiostro di un altro. Di solito si tocca l'inchiostro; ogni
 * tanto la domanda cambia, e si tocca il colore che si legge. Trenta secondi, dalla prima risposta.
 */

export const INK_MS = 30_000
/** Dopo uno sbaglio si resta fermi così a lungo. */
export const INK_STUN_MS = 700
export const MIN_ANSWER_MS = 150
const MAX_ANSWERS = Math.ceil(INK_MS / MIN_ANSWER_MS)
/** Quante giuste di fila servono per far valere doppio, e poi triplo. */
export const COMBOS = [5, 10]

export const INK_ACCURACY: AccuracyCurve = [
  [0, 0],
  [15, 25],
  [40, 60],
  [75, 85],
  [115, 100],
]

/** I colori, nell'ordine dei quattro bottoni. */
export type Tint = 0 | 1 | 2 | 3
export type InkCard = { word: Tint; ink: Tint; read: boolean }
/** Ogni parola: quella scritta + 4 × l'inchiostro + 16 se si deve leggere. */
export type InkData = { cards: number[] }
/** Ogni risposta: i ms dalla risposta prima × 4 + il colore; la prima parte da zero. */
export type InkMove = { answers: number[] }

export const cardOf = (card: number): InkCard => ({ word: (card % 4) as Tint, ink: (Math.floor(card / 4) % 4) as Tint, read: card >= 16 })
export const rightTint = (card: number) => (cardOf(card).read ? cardOf(card).word : cardOf(card).ink)
/** Quanto vale una risposta giusta che arriva dopo `streak` altre di fila. */
export const worthOf = (streak: number) => 1 + COMBOS.filter((n) => streak + 1 >= n).length

export type InkEnd = { points: number; right: number; wrong: number; streak: number; best: number; last: number }
export function readAnswers({ cards }: InkData, { answers }: InkMove): InkEnd | null {
  const out: InkEnd = { points: 0, right: 0, wrong: 0, streak: 0, best: 0, last: 0 }
  let at = 0
  let free = 0
  for (const [i, answer] of answers.entries()) {
    const gap = Math.floor(answer / 4)
    if (i ? gap < MIN_ANSWER_MS : gap !== 0) return null
    at += gap
    if (at > INK_MS || at < free) return null
    if (answer % 4 === rightTint(cards[i]!)) {
      out.points += worthOf(out.streak)
      out.right++
      out.streak++
      out.best = Math.max(out.best, out.streak)
      out.last = at
    } else {
      out.wrong++
      out.streak = 0
      free = at + INK_STUN_MS
    }
  }
  return out
}

export const inkRules: QuickRules<InkData, InkMove> = {
  limitMs: 50_000,
  generate(random = Math.random) {
    const cards: number[] = []
    let read = false
    let left = 6
    while (cards.length <= MAX_ANSWERS) {
      if (left-- === 0) {
        read = !read
        left = (read ? whole(random, 2, 4) : whole(random, 4, 7)) - 1
      }
      const word = whole(random, 0, 3)
      const ink = (word + whole(random, 1, 3)) % 4
      const card = word + 4 * ink + (read ? 16 : 0)
      // Mai due volte la stessa: sembrerebbe che la risposta non sia passata.
      if (card === cards.at(-1)) left++
      else cards.push(card)
    }
    return { cards }
  },
  schema: z.strictObject({
    answers: z
      .array(
        z
          .int()
          .min(0)
          .max(INK_MS * 4 + 3),
      )
      .max(MAX_ANSWERS),
  }),
  empty: { answers: [] },
  count(data, move) {
    const end = readAnswers(data, move)
    return end && { score: end.points, tiebreak: end.right * 100_000 - end.last }
  },
  lasts: (_data, { answers }) => answers.reduce((ms, answer) => ms + Math.floor(answer / 4), 0),
  accuracy: (score) => curveAccuracy(INK_ACCURACY, score),
  samples: ({ cards }) =>
    [
      [850, 40],
      [1_150, 9],
      [1_900, 3],
    ].map(([gap, slip]) => ({
      answers: Array.from(
        { length: Math.floor(INK_MS / gap!) },
        (_, i) => (i ? gap! * 4 : 0) + ((rightTint(cards[i]!) + (i % slip! === slip! - 1 ? 1 : 0)) % 4),
      ),
    })),
}
