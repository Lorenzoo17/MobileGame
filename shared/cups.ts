import { z } from 'zod'
import { accuracyOf } from './games.ts'

/*
 * Sotto il cilindro: tre cilindri sul tavolo, sotto uno c'è la stella (dal secondo giro anche il cuore).
 * Si alzano per far vedere dove sono, poi si scambiano a coppie. Quando si fermano, si tocca prima il cilindro
 * della stella e poi quello del cuore. Tre giri: 3, 4 e 5 scambi, sempre più veloci.
 * Il tempo di ogni momento del giro è fisso, così il telefono sa sempre dove sono i cilindri anche dopo un ricaricamento.
 */

export const CUPS = 3
/** I posti sul tavolo, da sinistra. I cilindri si chiamano con il posto da cui partono. */
export type Slot = 0 | 1 | 2

export type CupsLevel = {
  swapCount: number
  /** Quanto dura uno scambio, e la pausa fra due. */
  swapMs: number
  gapMs: number
  /** Il tempo per rispondere, quando si fermano. */
  answerMs: number
  /** Quanti premi: 1 la stella, 2 la stella e il cuore. */
  prizeCount: 1 | 2
}

export const CUPS_LEVELS: readonly CupsLevel[] = [
  { swapCount: 3, swapMs: 650, gapMs: 180, answerMs: 8_000, prizeCount: 1 },
  { swapCount: 4, swapMs: 540, gapMs: 150, answerMs: 9_000, prizeCount: 2 },
  { swapCount: 5, swapMs: 440, gapMs: 120, answerMs: 9_000, prizeCount: 2 },
]

/** Prima un attimo fermi, poi i cilindri si alzano e fanno vedere i premi, poi si riabbassano. */
export const LEAD_MS = 700
export const SHOW_MS = 1_800
export const LIFT_MS = 300

/** Un giro: sotto quale cilindro sono i premi (stella, poi cuore) e le coppie di posti che si scambiano. */
export type CupsRound = { prizes: Slot[]; swaps: [Slot, Slot][] }
export type CupsData = { rounds: CupsRound[] }
/** I cilindri toccati in ogni giro, nell'ordine: prima la stella, poi il cuore. */
export type CupsMove = { picks: Slot[][] }
/** Quello che il telefono riceve per un giro: il giro e il suo ritmo. */
export type CupsView = CupsRound & CupsLevel

export const MAX_FOUND = CUPS_LEVELS.reduce((sum, l) => sum + l.prizeCount, 0)

export const swapsStart = () => LEAD_MS + SHOW_MS
export const answerStart = (level: CupsLevel) => swapsStart() + level.swapCount * (level.swapMs + level.gapMs)
export const limitOfLevel = (level: CupsLevel) => answerStart(level) + level.answerMs
export const CUPS_LIMITS_MS = CUPS_LEVELS.map(limitOfLevel)

/** Quale cilindro sta in ogni posto dopo i primi k scambi. */
export function cupsAfter(swaps: [Slot, Slot][], k = swaps.length): Slot[] {
  const at: Slot[] = [0, 1, 2]
  for (const [a, b] of swaps.slice(0, k)) [at[a], at[b]] = [at[b]!, at[a]!]
  return at
}

/** Dove sono i premi alla fine: il posto del cilindro di ognuno. */
export const finalSlots = (round: CupsRound): Slot[] => {
  const at = cupsAfter(round.swaps)
  return round.prizes.map((cup) => at.indexOf(cup) as Slot)
}

/** I premi trovati in un giro: la prima scelta vale per la stella, la seconda per il cuore. */
export const foundIn = (round: CupsRound, picks: Slot[] | null | undefined) => {
  const slots = finalSlots(round)
  return slots.filter((slot, i) => picks?.[i] === slot).length
}

export function countCups(data: CupsData, move: CupsMove) {
  const found = data.rounds.map((round, i) => foundIn(round, move.picks[i]))
  return { score: found.reduce((a, b) => a + b, 0), tiebreak: found.at(-1) ?? 0 }
}

export const cupsAccuracy = (score: number) => accuracyOf(score, MAX_FOUND)

const slotSchema = z.union([z.literal(0), z.literal(1), z.literal(2)])
/** Due scelte al massimo, su cilindri diversi. */
export const picksSchema = z
  .array(slotSchema)
  .max(2)
  .refine((picks) => new Set(picks).size === picks.length, 'Due volte lo stesso cilindro.')
export const cupsMoveSchema = z.strictObject({ picks: z.array(picksSchema).length(CUPS_LEVELS.length) })

export const acceptablePicks = (data: CupsData, round: number, picks: Slot[]) =>
  !!data.rounds[round] && picks.length <= data.rounds[round].prizes.length

const pick = <T>(items: readonly T[], random: () => number) => items[Math.floor(random() * items.length)]!
const PAIRS: [Slot, Slot][] = [
  [0, 1],
  [1, 2],
  [0, 2],
]

/**
 * Gli scambi di un giro. La stella si muove in almeno metà degli scambi, così non basta guardare dov'era;
 * e non ci sono due scambi uguali di fila (si annullerebbero).
 */
export function generateRound(level: CupsLevel, random: () => number = Math.random): CupsRound {
  for (;;) {
    const star = pick([0, 1, 2] as Slot[], random)
    const heart = pick(
      ([0, 1, 2] as Slot[]).filter((s) => s !== star),
      random,
    )
    const swaps: [Slot, Slot][] = []
    while (swaps.length < level.swapCount) {
      const next = pick(PAIRS, random)
      if (swaps.at(-1) !== next) swaps.push(next)
    }
    let moves = 0
    swaps.forEach((_, k) => {
      const before = cupsAfter(swaps, k).indexOf(star)
      if (swaps[k]!.includes(before as Slot)) moves++
    })
    if (moves * 2 >= level.swapCount)
      return { prizes: level.prizeCount === 2 ? [star, heart] : [star], swaps: swaps.map(([a, b]) => [a, b]) }
  }
}

export const generateCupsData = (random: () => number = Math.random): CupsData => ({
  rounds: CUPS_LEVELS.map((level) => generateRound(level, random)),
})

export const viewOf = (data: CupsData, round: number): CupsView => ({ ...CUPS_LEVELS[round]!, ...data.rounds[round]! })

/** Le scelte giuste, quelle sbagliate e una a metà. */
export function sampleCupsMoves(data: CupsData): CupsMove[] {
  const right = data.rounds.map(finalSlots)
  const wrong = right.map((slots) => slots.map((s) => ((s + 1) % CUPS) as Slot).slice(0, 1))
  return [{ picks: right }, { picks: wrong }, { picks: [right[0]!, wrong[1]!, right[2]!.slice(0, 1)] }]
}
