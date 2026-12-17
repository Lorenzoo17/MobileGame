import { z } from 'zod'
import { curveAccuracy, ENDLESS_LEVELS, shrink, type AccuracyCurve } from './endless.ts'

/*
 * Luci nella notte: sulle insegne del tendone ci sono sei facce, sempre negli stessi posti.
 * Si accendono una alla volta e bisogna toccarle nello stesso ordine. Senza fine: ogni sequenza è più lunga e più
 * veloce della prima, e al primo tocco sbagliato (o allo scadere del tempo) la partita finisce.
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

/**
 * Il livello n (da 0): due lampi in più ogni volta (5, 7, 9, 11…), più brevi, e meno tempo per ogni tocco.
 * Il buio fra due lampi non scende sotto un quarto di secondo, se no due lampi della stessa faccia si confondono.
 */
export function lightsLevel(n: number): Level {
  const flashes = 5 + 2 * n
  return {
    flashes,
    flashMs: Math.round(shrink(600, 0.78, n, 200) / 10) * 10,
    gapMs: Math.max(250, 340 - 45 * n),
    answerMs: Math.round((flashes * shrink(2_000, 0.71, n, 600)) / 100) * 100,
  }
}

/** I livelli preparati per la sfida, dal più facile. */
export const LEVELS: readonly Level[] = Array.from({ length: ENDLESS_LEVELS }, (_, n) => lightsLevel(n))

/**
 * La precisione secondo le luci riaccese di fila. Le soglie cadono alla fine dei livelli:
 * 5 luci = livello 1 (25), 21 = livello 3 (60), 45 = livello 5 (85), 77 = livello 7 (100).
 */
export const LIGHTS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [5, 25],
  [21, 60],
  [45, 85],
  [77, 100],
]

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

/** Quanti tocchi giusti di fila dall'inizio della sequenza: al primo sbagliato ci si ferma. */
export function rightInARow(sequence: number[], taps: number[] | null) {
  let n = 0
  while (n < sequence.length && taps?.[n] === sequence[n]) n++
  return n
}

/** La sequenza è superata: tutti i lampi ripetuti giusti. */
export const cleared = (sequence: number[], taps: number[] | null) => rightInARow(sequence, taps) === sequence.length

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

/**
 * Le luci riaccese di fila, dalla prima sequenza fino al primo errore (il punteggio); niente spareggio.
 * null = mossa che non va con queste sequenze.
 */
export function countLights(data: LightsData, move: LightsMove) {
  if (move.taps.length !== data.sequences.length) return null
  if (!data.sequences.every((sequence, i) => acceptableTaps(sequence, move.taps[i]!))) return null
  let score = 0
  for (const [i, sequence] of data.sequences.entries()) {
    const right = rightInARow(sequence, move.taps[i]!)
    score += right
    if (right < sequence.length) break
  }
  return { score, tiebreak: 0 }
}

/** La precisione lungo la curva delle luci. */
export const lightsAccuracy = (lights: number) => curveAccuracy(LIGHTS_ACCURACY, lights)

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

/** Una partita che supera `levels` sequenze e sbaglia al lampo `at` della successiva (e lì finisce). */
export function playLights(data: LightsData, levels: number, at = 0): LightsMove {
  const wrong = (f: number) => (f + 1) % FACES
  return {
    taps: data.sequences.map((s, i) => (i < levels ? [...s] : i === levels ? [...s.slice(0, at), wrong(s[at]!)] : [])),
  }
}

/** Alcune mosse valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const sampleLightsMoves = (data: LightsData): LightsMove[] => [
  playLights(data, 6, 4),
  playLights(data, 4, 2),
  playLights(data, 3, 0),
  playLights(data, 2, 5),
  playLights(data, 1, 1),
  { taps: data.sequences.map(() => []) },
]
