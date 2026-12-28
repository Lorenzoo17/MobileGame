import type { z } from 'zod'

/*
 * I giochi veloci: giochi piccoli con una regola sola e un turno solo. Le regole di ognuno stanno in un file qui
 * accanto e hanno tutte questa forma: il server le monta in server/games/quick.ts, l'app in src/features/play/quick.
 * Il telefono manda solo i gesti; il risultato si ricalcola uguale di qua e di là.
 */

export type QuickRules<Data, Move> = {
  /** Quanto può durare in tutto il turno. */
  limitMs: number
  generate(random?: Random): Data
  schema: z.ZodType<Move>
  /** La mossa di chi non ha fatto niente. */
  empty: Move
  /** Punti e spareggio, più alti è meglio; null se la mossa non sta in piedi. */
  count(data: Data, move: Move): { score: number; tiebreak: number } | null
  /** Quanto è durata la partita secondo la mossa: non può essere più del tempo passato davvero. */
  lasts(data: Data, move: Move): number
  accuracy(score: number): number
  samples(data: Data): Move[]
  /** Dove conta il tempo impiegato: la mossa ricontrollata con l'orologio del server. */
  stamp?(data: Data, move: Move, elapsedMs: number): Move
}

export type Random = () => number

/** I giochi che si muovono vanno a scatti uguali per tutti: 60 al secondo. */
export const TICK_MS = 1000 / 60
export const seconds = (s: number) => Math.round(s * 60)

export const sum = (list: readonly number[]) => list.reduce((total, n) => total + n, 0)
export const between = (random: Random, a: number, b: number) => a + (b - a) * random()
export const whole = (random: Random, a: number, b: number) => a + Math.floor(random() * (b - a + 1))
export const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
export function shuffled<T>(random: Random, list: readonly T[]): T[] {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = whole(random, 0, i)
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Una curva che parte da `from` e si avvicina a `to`: dopo `half` è a metà strada. */
export const ease = (from: number, to: number, half: number, at: number) => to + (from - to) * 0.5 ** (at / half)
