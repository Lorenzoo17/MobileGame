import { z } from 'zod'
import { curveAccuracy, ENDLESS_LEVELS, shrink, type AccuracyCurve } from './endless.ts'

/*
 * Torre di peluche: una torre dopo l'altra, senza fine, sempre più difficili. I premi oscillano sopra la pila e un tocco
 * li lascia cadere dritti. Il punto giallo sotto il premio deve finire sul ripiano piatto del premio di sotto
 * (il primo sul piedistallo): se finisce nel vuoto il premio cade e la partita è finita.
 * Dalla seconda torre anche il piedistallo scorre avanti e indietro: conta dove si trova quando il premio arriva giù.
 * Vince chi impila più premi in tutto; a parità, chi ha lasciato più margine nell'appoggio più precario.
 * Tutto qui si ricalcola uguale sul telefono e sul server.
 *
 * Le misure sono in unità del disegno, largo 100. Le posizioni dei premi sulla torre sono contate dal centro
 * del piedistallo (che sta in CENTER, più il suo scorrere nell'ultima torre).
 */

export const CENTER = 50
/** Il ripiano del piedistallo, dove va il primo premio. */
export const PEDESTAL_TOP = 30
/** La pausa prima che arrivi il primo premio. */
export const LEAD_MS = 1_000
/** Da quando si tocca a quando arriva il premio dopo: la caduta e un attimo per guardare. */
export const NEXT_MS = 1_000
/** Quanto ci mette un premio a cadere sulla torre: con il piedistallo che scorre, conta dove si trova a quel punto. */
export const LAND_MS = 450
/** Quanti premi ha ogni torre (5, 6, 7, poi sempre 8: uno per peluche) e quanto tempo c'è. */
export const LEVEL_PRIZES = Array.from({ length: ENDLESS_LEVELS }, (_, n) => Math.min(8, 5 + n))
export const TOWER_LIMITS_MS = LEVEL_PRIZES.map((_, n) => [25_000, 28_000, 32_000][n] ?? 34_000)

/**
 * La precisione secondo i premi in piedi. Le soglie cadono alla fine delle torri:
 * 5 premi = torre 1 (20), 18 = torre 3 (60), 34 = torre 5 (85), 50 = torre 7 (100).
 */
export const TOWER_ACCURACY: AccuracyCurve = [
  [0, 0],
  [5, 20],
  [18, 60],
  [34, 85],
  [50, 100],
]

/** Un premio: com'è fatto (kind), il ripiano in cima (top, largo quanto il premio), l'altezza e come oscilla. */
export type Prize = { kind: number; top: number; height: number; amplitude: number; periodMs: number; phase: number }
/**
 * Come scorre il piedistallo: parte quando arriva il premio numero fromPrize (da 0: subito), con quel periodo,
 * e accelera di speedUp ogni 10 secondi (0,9 = +90%). Nella seconda torre parte dal quarto premio, nell'ultima da subito.
 */
export type Slide = { amplitude: number; periodMs: number; phase: number; speedUp: number; fromPrize: number }
export type TowerLevel = { prizes: Prize[]; slide: Slide | null }
export type TowerData = { levels: TowerLevel[] }
/** Per ogni torre, quando si è toccato per ogni premio lasciato cadere, in millisecondi dall'inizio della torre. */
export type TowerMove = { drops: number[][] }

const wave = (amplitude: number, periodMs: number, phase: number, ms: number) => amplitude * Math.sin(2 * Math.PI * (ms / periodMs + phase))

/** Dove si trova il premio, che oscilla da quando è arrivato. */
export const swingX = (prize: Prize, sinceMs: number) => CENTER + wave(prize.amplitude, prize.periodMs, prize.phase, sinceMs)

/**
 * Da quando scorre il piedistallo, in millisecondi dall'inizio della torre, dati i tocchi fatti fin lì:
 * quando è arrivato il premio fromPrize. Infinity se ferma (o se quel premio non è ancora arrivato).
 */
export function slideStart(level: TowerLevel, drops: number[]) {
  const from = level.slide?.fromPrize
  if (from === undefined) return Infinity
  if (from === 0) return 0
  return drops.length >= from ? drops[from - 1]! + NEXT_MS : Infinity
}

/** Di quanto è scostato il piedistallo dal centro a quel momento della torre (0 se sta fermo), se scorre da start. */
export function slideAt(level: TowerLevel, ms: number, start = 0) {
  if (!level.slide || ms < start) return 0
  const { amplitude, periodMs, phase, speedUp } = level.slide
  const t = ms - start
  // La velocità cresce col tempo (1 + speedUp per ogni 10 s): i giri fatti sono l'integrale, t + speedUp·t²/20000.
  return wave(amplitude, periodMs, phase, t + (speedUp * t * t) / 20_000)
}

/** Il ripiano su cui deve cadere il premio i: quello del premio di sotto, o il piedistallo. */
export const shelfOf = (level: TowerLevel, i: number) => (i === 0 ? PEDESTAL_TOP : level.prizes[i - 1]!.top)

/** Un premio arrivato giù: dove sta rispetto al centro del piedistallo, con quanto margine, e se regge. */
export type Landing = { x: number; margin: number; ok: boolean; appearedAt: number }

/**
 * Ricostruisce una torre dai tocchi: dove è caduto ogni premio e con quanto margine.
 * Si ferma al primo premio caduto nel vuoto. null se i tocchi non possono essere veri (prima che il premio arrivasse).
 */
export function buildTower(level: TowerLevel, drops: number[]): Landing[] | null {
  const landings: Landing[] = []
  let appearedAt = LEAD_MS
  let below = 0
  for (const [i, drop] of drops.entries()) {
    const prize = level.prizes[i]
    if (!prize || drop < appearedAt) return null
    const x = swingX(prize, drop - appearedAt) - CENTER - slideAt(level, drop + LAND_MS, slideStart(level, drops.slice(0, i)))
    const margin = shelfOf(level, i) / 2 - Math.abs(x - below)
    const ok = margin >= 0
    landings.push({ x, margin, ok, appearedAt })
    if (!ok) return i === drops.length - 1 ? landings : null
    below = x
    appearedAt = drop + NEXT_MS
  }
  return landings
}

/** Quando arriva il premio dopo questi tocchi. */
export const nextAppearance = (drops: number[]) => (drops.length === 0 ? LEAD_MS : drops.at(-1)! + NEXT_MS)

export const standing = (landings: Landing[]) => landings.filter((l) => l.ok)

/** La torre è completa: tutti i premi in piedi. */
export const complete = (level: TowerLevel, drops: number[] | null) =>
  standing(buildTower(level, drops ?? []) ?? []).length === level.prizes.length

/**
 * In piedi dalla prima torre fino alla prima caduta (il punteggio) e margine dell'appoggio più precario,
 * in decimi di unità (0 se non c'è niente).
 */
export function countTower(data: TowerData, move: TowerMove) {
  if (move.drops.length > data.levels.length) return null
  const up: Landing[] = []
  for (const [i, drops] of move.drops.entries()) {
    const landings = buildTower(data.levels[i]!, drops)
    if (!landings) return null
    up.push(...standing(landings))
    if (standing(landings).length < data.levels[i]!.prizes.length) break
  }
  return { score: up.length, tiebreak: up.length ? Math.round(10 * Math.min(...up.map((l) => l.margin))) : 0 }
}

export const towerAccuracy = (score: number) => curveAccuracy(TOWER_ACCURACY, score)

export const dropsSchema = z
  .array(
    z
      .number()
      .int()
      .min(0)
      .max(Math.max(...TOWER_LIMITS_MS)),
  )
  .max(Math.max(...LEVEL_PRIZES))
export const towerMoveSchema = z.strictObject({ drops: z.array(dropsSchema).max(LEVEL_PRIZES.length) })

/** I tocchi devono stare nel tempo e non venire dal futuro. */
export const acceptableDrops = (level: TowerLevel, drops: number[], elapsedMs = Infinity) =>
  drops.every((d) => d <= elapsedMs + 1_000) && buildTower(level, drops) !== null

const between = (low: number, high: number, random: () => number) => low + (high - low) * random()
const round1 = (n: number) => Math.round(n * 10) / 10

type Rule = { width: number[]; amplitude: number[]; grow: number; period: number[]; speedUp: number }

/**
 * Le prime tre torri: i ripiani si stringono, l'oscillazione si allarga (grow) e accelera (speedUp sul periodo) premio
 * dopo premio. La seconda è più veloce di un terzo abbondante della prima; nella terza accelerano di più i premi e
 * scorre anche il piedistallo, sempre più in fretta. Dalla quarta in poi la stessa curva continua (ruleOf).
 */
const FIRST: Rule[] = [
  { width: [26, 30], amplitude: [16, 22], grow: 4, period: [2_600, 2_900], speedUp: 500 },
  // Il 35% più veloce di prima: periodi divisi per 1,35 (erano 2000–2300, −550).
  { width: [22, 27], amplitude: [22, 28], grow: 4, period: [1_480, 1_700], speedUp: 410 },
  { width: [20, 24], amplitude: [24, 30], grow: 7, period: [1_500, 1_750], speedUp: 650 },
]

/** Dalla quarta torre: ogni volta ripiani un po' più stretti, oscillazione più larga e il 7% più veloce, fino a un limite. */
function ruleOf(level: number): Rule {
  if (level < FIRST.length) return FIRST[level]!
  const k = level - FIRST.length + 1
  const fast = shrink(1, 0.93, k, 0.6)
  return {
    width: [Math.max(14, 20 - k), Math.max(16, 24 - k)],
    amplitude: [Math.min(34, 24 + k), Math.min(38, 30 + k)],
    grow: 7,
    period: [Math.round(1_500 * fast), Math.round(1_750 * fast)],
    speedUp: Math.round(650 * fast),
  }
}

/**
 * Il piedistallo: fermo nella prima torre; nella seconda comincia a scorrere dagli ultimi 3 premi, partendo dal centro;
 * nell'ultima scorre da subito, più lontano, e accelera di più.
 */
function slideOf(level: number, random: () => number): Slide | null {
  if (level === 0) return null
  if (level === 1) {
    return {
      amplitude: round1(between(8, 11, random)),
      periodMs: Math.round(between(3_400, 3_900, random) / 10) * 10,
      phase: 0,
      speedUp: 0.6,
      fromPrize: LEVEL_PRIZES[1]! - 3,
    }
  }
  // Dalla terza torre scorre da subito; dopo, ogni torre un po' più lontano e più in fretta.
  const k = level - 2
  const fast = shrink(1, 0.93, k, 0.55)
  return {
    amplitude: round1(between(Math.min(16, 10 + k), Math.min(19, 13 + k), random)),
    periodMs: Math.round(between(3_200 * fast, 3_800 * fast, random) / 10) * 10,
    phase: round1(random()),
    speedUp: Math.min(1.3, 0.9 + 0.05 * k),
    fromPrize: 0,
  }
}

export function generateTowerData(random: () => number = Math.random): TowerData {
  return {
    levels: LEVEL_PRIZES.map((count, level) => {
      const rule = ruleOf(level)
      const kinds = Array.from({ length: 8 }, (_, i) => i)
        .sort(() => random() - 0.5)
        .slice(0, count)
      return {
        prizes: kinds.map((kind, i) => {
          const step = i / (count - 1)
          return {
            kind,
            top: round1(between(rule.width[0]! - 4 * step, rule.width[1]! - 4 * step, random)),
            height: round1(between(11.2, 12.6, random)),
            amplitude: round1(between(rule.amplitude[0]! + rule.grow * step, rule.amplitude[1]! + rule.grow * step, random)),
            periodMs: Math.round(between(rule.period[0]! - rule.speedUp * step, rule.period[1]! - rule.speedUp * step, random) / 10) * 10,
            phase: round1(random()),
          }
        }),
        slide: slideOf(level, random),
      }
    }),
  }
}

/**
 * Il primo tocco, dopo che il premio è arrivato, che lo fa atterrare a x dal centro del piedistallo (se ci arriva).
 * Con il piedistallo che scorre non c'è una formula: si cerca il momento giusto un millisecondo alla volta.
 */
export function dropAt(level: TowerLevel, i: number, appearedAt: number, x: number, start = Infinity) {
  const prize = level.prizes[i]!
  const off = (t: number) => swingX(prize, t - appearedAt) - CENTER - slideAt(level, t + LAND_MS, start) - x
  let best = appearedAt + 50
  let bestGap = Infinity
  let before = off(best)
  for (let t = best + 1; t < appearedAt + 3 * prize.periodMs; t++) {
    const now = off(t)
    if (Math.sign(now) !== Math.sign(before)) return t
    if (Math.abs(now) < bestGap) [best, bestGap] = [t, Math.abs(now)]
    before = now
  }
  return best
}

/** Una torre giocata mirando sempre a quella distanza dal centro del premio di sotto (frazione del mezzo ripiano). */
export function playLevel(level: TowerLevel, aims: number[]): number[] {
  const drops: number[] = []
  let below = 0
  for (const [i, aim] of aims.slice(0, level.prizes.length).entries()) {
    drops.push(dropAt(level, i, nextAppearance(drops), below + (aim * shelfOf(level, i)) / 2, slideStart(level, drops)))
    const landing = buildTower(level, drops)!.at(-1)!
    if (!landing.ok) break
    below = landing.x
  }
  return drops
}

/** Le torri giocate con quelle mire, una per torre: dopo la prima torre non completa la partita è finita. */
export function playTower(data: TowerData, aims: number[][]): TowerMove {
  const drops: number[][] = []
  let going = true
  for (const [i, level] of data.levels.entries()) {
    drops.push(going ? playLevel(level, aims[i] ?? []) : [])
    going &&= complete(level, drops[i]!)
  }
  return { drops }
}

const centered = (n: number) => Array<number>(n).fill(0)

export const sampleTowerMoves = (data: TowerData): TowerMove[] => [
  playTower(data, LEVEL_PRIZES.slice(0, 4).map(centered)),
  playTower(data, [centered(5), [0, 0.5, -0.5, 0.3, 0, 0.4], [0, 0.3, 3]]),
  playTower(data, [[0, 0.2, 3]]),
  { drops: data.levels.map(() => []) },
]
