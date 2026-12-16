import { z } from 'zod'
import { accuracyOf } from './games.ts'

/*
 * Torre di peluche: otto premi, uno alla volta, oscillano sopra la pila. Un tocco li lascia cadere dritti.
 * Il punto giallo sotto il premio deve finire sul ripiano piatto del premio di sotto (il primo sul piedistallo):
 * se finisce nel vuoto il premio cade e la torre si ferma lì. Vince chi impila più premi; a parità, chi ha
 * lasciato più margine nell'appoggio più precario. Tutto qui si ricalcola uguale sul telefono e sul server.
 *
 * Le misure sono in unità del disegno, largo 100.
 */

export const CENTER = 50
/** Il ripiano del piedistallo, dove va il primo premio. */
export const PEDESTAL_TOP = 30
/** La pausa prima che arrivi il primo premio. */
export const LEAD_MS = 1_000
/** Da quando si tocca a quando arriva il premio dopo: la caduta e un attimo per guardare. */
export const NEXT_MS = 1_000
/** Il tempo per tutta la torre. */
export const TOWER_LIMIT_MS = 45_000
export const PRIZES = 8

/** Un premio: com'è fatto (kind), il ripiano su cui appoggia (base) e quello in cima (top), e come oscilla. */
export type Prize = { kind: number; base: number; top: number; height: number; amplitude: number; periodMs: number; phase: number }
export type TowerData = { prizes: Prize[] }
/** Quando si è toccato per ogni premio lasciato cadere, in millisecondi dall'inizio. */
export type TowerMove = { drops: number[] }

/** Dove si trova il premio, che oscilla da quando è arrivato. */
export const swingX = (prize: Prize, sinceMs: number) =>
  CENTER + prize.amplitude * Math.sin(2 * Math.PI * (sinceMs / prize.periodMs + prize.phase))

/** Il ripiano su cui deve cadere il premio i: quello del premio di sotto, o il piedistallo. */
export const shelfOf = (data: TowerData, i: number) => (i === 0 ? PEDESTAL_TOP : data.prizes[i - 1]!.top)

export type Landing = { x: number; margin: number; ok: boolean; appearedAt: number }

/**
 * Ricostruisce la torre dai tocchi: dove è caduto ogni premio e con quanto margine.
 * Si ferma al primo premio caduto nel vuoto. null se i tocchi non possono essere veri (prima che il premio arrivasse).
 */
export function buildTower(data: TowerData, drops: number[]): Landing[] | null {
  const landings: Landing[] = []
  let appearedAt = LEAD_MS
  let below = CENTER
  for (const [i, drop] of drops.entries()) {
    const prize = data.prizes[i]
    if (!prize || drop < appearedAt) return null
    const x = swingX(prize, drop - appearedAt)
    const margin = shelfOf(data, i) / 2 - Math.abs(x - below)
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

/** In piedi e margine dell'appoggio più precario, in decimi di unità (0 se non c'è niente). */
export function countTower(data: TowerData, move: TowerMove) {
  const landings = buildTower(data, move.drops)
  if (!landings) return null
  const up = standing(landings)
  return { score: up.length, tiebreak: up.length ? Math.round(10 * Math.min(...up.map((l) => l.margin))) : 0 }
}

export const towerAccuracy = (score: number) => accuracyOf(score, PRIZES)

export const towerMoveSchema = z.strictObject({ drops: z.array(z.number().int().min(0).max(TOWER_LIMIT_MS)).max(PRIZES) })
export const dropsSchema = towerMoveSchema.shape.drops

/** I tocchi devono stare nel tempo e non venire dal futuro. */
export const acceptableDrops = (data: TowerData, drops: number[], elapsedMs = Infinity) =>
  drops.every((d) => d <= elapsedMs + 1_000) && buildTower(data, drops) !== null

const between = (low: number, high: number, random: () => number) => low + (high - low) * random()
const round1 = (n: number) => Math.round(n * 10) / 10

/**
 * Dal più facile al più difficile: i premi oscillano sempre più veloci e i ripiani si stringono.
 * Gli ultimi corrono di più: l'oscillazione si allarga soprattutto alla fine (step²), così vanno più lontano
 * nello stesso tempo. L'ampiezza cambia da un premio all'altro, così non basta lasciarli cadere sempre in fondo.
 */
export function generateTowerData(random: () => number = Math.random): TowerData {
  const kinds = Array.from({ length: PRIZES }, (_, i) => i).sort(() => random() - 0.5)
  return {
    prizes: kinds.map((kind, i) => {
      const step = i / (PRIZES - 1)
      const late = step * step
      return {
        kind,
        base: round1(between(18, 26, random)),
        top: round1(between(20 - 6 * step, 24 - 6 * step, random)),
        height: round1(between(6.8, 8.2, random)),
        amplitude: round1(between(15 + 13 * late, 23 + 13 * late, random)),
        periodMs: Math.round(between(2_600 - 1_350 * step, 2_900 - 1_450 * step, random) / 10) * 10,
        phase: round1(random()),
      }
    }),
  }
}

/** Il tocco che fa cadere il premio i esattamente a x (se ci arriva), dopo che è arrivato. */
export function dropAt(prize: Prize, appearedAt: number, x: number) {
  const target = Math.max(-1, Math.min(1, (x - CENTER) / prize.amplitude))
  const angle = Math.asin(target) / (2 * Math.PI)
  let cycles = angle - prize.phase
  while (cycles < 0.05) cycles += 1
  return Math.round(appearedAt + cycles * prize.periodMs)
}

/** Una torre giocata mirando sempre a quella distanza dal centro del premio di sotto (frazione del mezzo ripiano). */
export function playTower(data: TowerData, aims: number[]): TowerMove {
  const drops: number[] = []
  let below = CENTER
  for (const [i, aim] of aims.entries()) {
    const prize = data.prizes[i]!
    const wanted = below + (aim * shelfOf(data, i)) / 2
    const x = Math.max(CENTER - prize.amplitude, Math.min(CENTER + prize.amplitude, wanted))
    const drop = dropAt(prize, nextAppearance(drops), x)
    drops.push(drop)
    const landing = buildTower(data, drops)!.at(-1)!
    if (!landing.ok) break
    below = landing.x
  }
  return { drops }
}

export const sampleTowerMoves = (data: TowerData): TowerMove[] => [
  playTower(data, Array(PRIZES).fill(0)),
  playTower(data, [0, 0.5, -0.5, 0.3, 0, 0.8, -0.2, 0]),
  playTower(data, [0, 0.2, 3]),
  { drops: [] },
]
