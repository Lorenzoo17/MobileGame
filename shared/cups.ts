import { z } from 'zod'
import { curveAccuracy, ENDLESS_LEVELS, shrink, type AccuracyCurve } from './endless.ts'

/*
 * Sotto il cilindro: tre cilindri sul tavolo, sotto uno c'è la stella (dal secondo giro anche il cuore).
 * Si alzano per far vedere dove sono, poi si scambiano a coppie. Quando si fermano, si tocca prima il cilindro
 * della stella e poi quello del cuore. Senza fine: ogni giro ha due scambi in più ed è più veloce,
 * e al primo premio sbagliato (o allo scadere del tempo) la partita finisce.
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

/** Il giro n (da 0): 5, 7, 9, 11… scambi, sempre più rapidi; dal secondo giro anche il cuore. */
export function cupsLevel(n: number): CupsLevel {
  return {
    swapCount: 5 + 2 * n,
    swapMs: Math.round(shrink(560, 0.79, n, 200) / 10) * 10,
    gapMs: Math.max(40, 140 - 30 * n),
    answerMs: n === 0 ? 8_000 : 9_000,
    prizeCount: n === 0 ? 1 : 2,
  }
}

/** I giri preparati per la sfida, dal più facile. */
export const CUPS_LEVELS: readonly CupsLevel[] = Array.from({ length: ENDLESS_LEVELS }, (_, n) => cupsLevel(n))

/**
 * La precisione secondo i premi trovati di fila. Le soglie cadono alla fine dei giri:
 * 1 premio = giro 1 (20), 5 = giro 3 (60), 9 = giro 5 (85), 15 = giro 8 (100).
 */
export const CUPS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [1, 20],
  [5, 60],
  [9, 85],
  [15, 100],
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

/** I premi trovati di fila in un giro: prima la stella, poi il cuore; dopo uno sbagliato non conta più niente. */
export const foundIn = (round: CupsRound, picks: Slot[] | null | undefined) => {
  const slots = finalSlots(round)
  let n = 0
  while (n < slots.length && picks?.[n] === slots[n]) n++
  return n
}

/** Il giro è superato: tutti i premi trovati. */
export const clearedRound = (round: CupsRound, picks: Slot[] | null | undefined) => foundIn(round, picks) === round.prizes.length

/** I premi trovati di fila, dal primo giro fino al primo errore (il punteggio); niente spareggio. */
export function countCups(data: CupsData, move: CupsMove) {
  let score = 0
  for (const [i, round] of data.rounds.entries()) {
    score += foundIn(round, move.picks[i])
    if (!clearedRound(round, move.picks[i])) break
  }
  return { score, tiebreak: 0 }
}

export const cupsAccuracy = (score: number) => curveAccuracy(CUPS_ACCURACY, score)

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

/** Una partita che supera `levels` giri; nel successivo trova `found` premi e poi sbaglia (e lì finisce). */
export function playCups(data: CupsData, levels: number, found = 0): CupsMove {
  return {
    picks: data.rounds.map((round, i) => {
      const right = finalSlots(round)
      if (i < levels) return right
      if (i > levels) return []
      const miss = ([0, 1, 2] as Slot[]).find((s) => s !== right[found] && !right.slice(0, found).includes(s))!
      return [...right.slice(0, found), miss]
    }),
  }
}

/** Alcune partite, dalla più lunga alla più corta. */
export const sampleCupsMoves = (data: CupsData): CupsMove[] => [
  playCups(data, 5, 1),
  playCups(data, 3),
  playCups(data, 1, 1),
  playCups(data, 0),
]
