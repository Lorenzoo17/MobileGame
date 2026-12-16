import { z } from 'zod'
import { accuracyOf } from './games.ts'

/*
 * Luci nella notte: sulle insegne del tendone ci sono sei facce, sempre negli stessi posti.
 * Si accendono una alla volta e bisogna toccarle nello stesso ordine. Tre sequenze, sempre più lunghe e veloci.
 * Qui c'è tutto quello che serve sia al telefono (mostrare i lampi) sia al server (ricontare le luci).
 */

/** Le facce, indicate dal loro posto sull'insegna: 0–2 nella fila in alto, 3–5 in quella in basso. */
export const FACES = 6

export type Level = {
  /** Quanti lampi. */
  flashes: number
  /** Quanto resta accesa una faccia. */
  flashMs: number
  /** Il buio fra due lampi: deve bastare a distinguere due lampi della stessa faccia. */
  gapMs: number
  /** Il tempo per rispondere, dopo l'ultimo lampo. */
  answerMs: number
}

/** La pausa prima del primo lampo, per prepararsi. */
export const LEAD_MS = 1_000

/** Dal più facile al più difficile: più lampi, più veloci, meno tempo per rispondere. */
export const LEVELS: readonly Level[] = [
  { flashes: 4, flashMs: 700, gapMs: 400, answerMs: 10_000 },
  { flashes: 5, flashMs: 550, gapMs: 320, answerMs: 9_000 },
  { flashes: 6, flashMs: 420, gapMs: 260, answerMs: 8_000 },
]

/** Le luci di una partita perfetta: 4 + 5 + 6. */
export const MAX_LIGHTS = LEVELS.reduce((sum, l) => sum + l.flashes, 0)

/** Le sequenze del giorno: una per livello, con i posti delle facce che si accendono. */
export type LightsData = { sequences: number[][] }
/** I tocchi di ogni sequenza; più corti della sequenza se il tempo è finito prima. */
export type LightsMove = { taps: number[][] }

/** Quello che il telefono riceve di una sequenza quando comincia: i lampi e i loro tempi. */
export type LightsRound = Level & { sequence: number[] }

/** Quando parte il lampo numero i, contando dall'inizio del turno. */
export const flashAt = (level: Level, i: number) => LEAD_MS + i * (level.flashMs + level.gapMs)
/** Quanto durano i lampi, dall'inizio del turno alla fine dell'ultimo. */
export const watchMs = (level: Level) => flashAt(level, level.flashes - 1) + level.flashMs
/** Il tempo di un turno: guardare e poi rispondere. */
export const LIGHTS_LIMITS_MS = LEVELS.map((level) => watchMs(level) + level.answerMs)

const face = z
  .number()
  .int()
  .min(0)
  .max(FACES - 1)
export const tapsSchema = z.array(face).max(LEVELS.at(-1)!.flashes)
export const lightsMoveSchema = z.strictObject({ taps: z.array(tapsSchema).length(LEVELS.length) })

/** I tocchi vanno bene se non sono più dei lampi della sequenza. */
export const acceptableTaps = (sequence: number[] | undefined, taps: number[]) => !!sequence && taps.length <= sequence.length

/** Per ogni lampo: true se il tocco nello stesso punto è sulla faccia giusta. */
export const hitsOf = (sequence: number[], taps: number[]) => sequence.map((faceIndex, i) => taps[i] === faceIndex)

/** La serie più lunga di risposte giuste di fila, dentro una sequenza. */
export function longestRun(hits: boolean[]) {
  let best = 0
  let run = 0
  for (const hit of hits) {
    run = hit ? run + 1 : 0
    best = Math.max(best, run)
  }
  return best
}

/** Luci accese (il punteggio) e serie più lunga (lo spareggio). null = mossa che non va con queste sequenze. */
export function countLights(data: LightsData, move: LightsMove) {
  if (move.taps.length !== data.sequences.length) return null
  if (!data.sequences.every((sequence, i) => acceptableTaps(sequence, move.taps[i]!))) return null
  const hits = data.sequences.map((sequence, i) => hitsOf(sequence, move.taps[i]!))
  return {
    score: hits.reduce((sum, h) => sum + h.filter(Boolean).length, 0),
    tiebreak: Math.max(...hits.map(longestRun)),
  }
}

/** 100 solo con tutte le luci, poi in proporzione: 12 luci su 15 = 80. */
export const lightsAccuracy = (lights: number, max: number = MAX_LIGHTS) => accuracyOf(lights, max)

/**
 * Una sequenza: almeno una faccia si accende due volte (è il bello del gioco) e mai tre volte di fila.
 * Dal secondo livello una faccia si riaccende subito dopo sé stessa: bisogna contare i due lampi.
 */
export function generateSequence(length: number, twiceInARow: boolean, random: () => number = Math.random): number[] {
  const pick = () => Math.floor(random() * FACES)
  for (;;) {
    const sequence = Array.from({ length }, pick)
    const repeats = new Set(sequence).size < length
    const doubles = sequence.some((f, i) => i > 0 && sequence[i - 1] === f)
    const triples = sequence.some((f, i) => i > 1 && sequence[i - 1] === f && sequence[i - 2] === f)
    if (repeats && !triples && doubles === twiceInARow) return sequence
  }
}

export function generateLightsData(random: () => number = Math.random): LightsData {
  return { sequences: LEVELS.map((level, i) => generateSequence(level.flashes, i > 0, random)) }
}

export const roundOf = (data: LightsData, round: number): LightsRound | null => {
  const sequence = data.sequences[round]
  const level = LEVELS[round]
  return sequence && level ? { ...level, sequence } : null
}

/** Alcune mosse valide, dalla perfetta alla vuota: per i dati di prova e i test. */
export function sampleLightsMoves(data: LightsData): LightsMove[] {
  const { sequences } = data
  const wrong = (f: number) => (f + 1) % FACES
  return [
    { taps: sequences.map((s) => [...s]) },
    { taps: sequences.map((s, i) => s.map((f, j) => (j === i + 1 ? wrong(f) : f))) },
    { taps: sequences.map((s) => s.map((f, j) => (j % 2 === 0 ? f : wrong(f)))) },
    { taps: sequences.map((s, i) => (i === 2 ? s.slice(0, 3) : [...s])) },
    { taps: sequences.map((s) => s.map(wrong)) },
    { taps: sequences.map(() => []) },
  ]
}
