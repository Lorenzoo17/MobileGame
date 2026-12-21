import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * La pista delle biglie: una pista di legno con le sponde, un bersaglio dipinto in fondo e qualche ostacolo.
 * Si lanciano cinque biglie, una alla volta, dal punto di lancio in basso; ognuna rotola finché l'attrito non la ferma.
 * Le biglie rimbalzano sulle sponde e sugli ostacoli e si urtano fra loro. Se una torna indietro oltre la riga
 * di lancio cade nella canaletta: è persa.
 * Alla fine conta quanto stanno lontane dal centro del bersaglio, tutte insieme: meno è meglio.
 *
 * Il telefono manda solo la spinta di ogni biglia; il server rifà tutti i rotolamenti. I conti usano solo
 * somme, prodotti, divisioni e radici quadrate: escono uguali su ogni telefono e sul server.
 */

export const TICKS_PER_SECOND = 120
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

/** La pista, in unità da 10 cm: larga 6, lunga 15. Le x vanno da -3 a 3, le y dal lancio (0) al fondo. */
export const WIDTH = 6
export const LENGTH = 15
export const HALF = WIDTH / 2
/** Il raggio di una biglia. */
export const RADIUS = 0.28
/** La riga di lancio: chi torna indietro oltre questa cade nella canaletta. */
export const FOUL = 1.4
/** Dove parte ogni biglia. */
export const LAUNCH: Point = [0, 0.7]
export const MARBLES = 5

/** Quanto rallenta una biglia che rotola, in unità al secondo, ogni secondo. */
export const FRICTION = 2.2
/** La spinta più forte, in unità al secondo: basta per arrivare in fondo e tornare indietro. */
export const MAX_SPEED = 11
/** Sotto questa velocità la biglia è ferma. */
const REST = 0.03
/** Quanto rimbalza: sulle sponde, sui paletti, sulle assi, fra due biglie. */
const BOUNCE = { sponda: 0.6, paletto: 0.7, asse: 0.6, biglia: 0.92 }
/** Un rotolamento non dura mai più di così (non succede: l'attrito ferma tutto prima). */
const MAX_ROLL_TICKS = 30 * TICKS_PER_SECOND

export type Point = [x: number, y: number]
export const POST_RADIUS = 0.3
export const BAR_RADIUS = 0.16
export type Obstacle = { kind: 'paletto'; at: Point } | { kind: 'asse'; a: Point; b: Point }
/** Il bersaglio e gli ostacoli: cambiano ogni giorno. */
export type MarbleData = { target: Point; obstacles: Obstacle[] }

/** Una spinta, in centesimi di unità al secondo, verso destra e verso il fondo. */
export type Shot = [vx: number, vy: number]
export type MarbleMove = { shots: Shot[] }

export type Marble = { x: number; y: number; vx: number; vy: number; out: boolean }

/** Il tempo per tutte e cinque le biglie. */
export const MARBLES_LIMIT_MS = 150_000

// ---------------------------------------------------------------- Le spinte valide

const MAX_SHOT = MAX_SPEED * 100
/** Una biglia deve andare almeno un po' verso il fondo. */
const MIN_FORWARD = 30
export const validShot = ([vx, vy]: Shot) => vy >= MIN_FORWARD && vx * vx + vy * vy <= MAX_SHOT * MAX_SHOT

const shotSchema = z.tuple([z.number().int().min(-MAX_SHOT).max(MAX_SHOT), z.number().int().min(MIN_FORWARD).max(MAX_SHOT)])
export const marbleMoveSchema = z.strictObject({ shots: z.array(shotSchema).max(MARBLES) })

// ---------------------------------------------------------------- Il rotolamento

/** Quanto è vicino il punto p al segmento ab: il punto più vicino del segmento. */
function nearest(px: number, py: number, [ax, ay]: Point, [bx, by]: Point): Point {
  const dx = bx - ax
  const dy = by - ay
  const len = dx * dx + dy * dy
  let t = len > 0 ? ((px - ax) * dx + (py - ay) * dy) / len : 0
  t = t < 0 ? 0 : t > 1 ? 1 : t
  return [ax + dx * t, ay + dy * t]
}

/** Se la biglia tocca un tondo di raggio r centrato in (cx, cy), la mette fuori e la fa rimbalzare. */
function bounceOff(m: Marble, cx: number, cy: number, r: number, bounce: number) {
  const dx = m.x - cx
  const dy = m.y - cy
  const reach = r + RADIUS
  const d2 = dx * dx + dy * dy
  if (d2 >= reach * reach) return
  const d = Math.sqrt(d2)
  const nx = d > 1e-9 ? dx / d : 0
  const ny = d > 1e-9 ? dy / d : -1
  m.x = cx + nx * reach
  m.y = cy + ny * reach
  const vn = m.vx * nx + m.vy * ny
  if (vn < 0) {
    m.vx -= (1 + bounce) * vn * nx
    m.vy -= (1 + bounce) * vn * ny
  }
}

const moving = (m: Marble) => !m.out && (m.vx !== 0 || m.vy !== 0)

/** Un passo: attrito, movimento, sponde, ostacoli, urti fra biglie, canaletta. */
function stepAll(data: MarbleData, marbles: Marble[]) {
  const slow = FRICTION * DT
  for (const m of marbles) {
    if (!moving(m)) continue
    const speed = Math.sqrt(m.vx * m.vx + m.vy * m.vy)
    if (speed <= slow || speed < REST) {
      m.vx = 0
      m.vy = 0
      continue
    }
    const k = (speed - slow) / speed
    m.vx *= k
    m.vy *= k
    m.x += m.vx * DT
    m.y += m.vy * DT
  }
  for (const m of marbles) {
    if (m.out) continue
    if (m.x < -HALF + RADIUS) {
      m.x = -HALF + RADIUS
      if (m.vx < 0) m.vx = -m.vx * BOUNCE.sponda
    } else if (m.x > HALF - RADIUS) {
      m.x = HALF - RADIUS
      if (m.vx > 0) m.vx = -m.vx * BOUNCE.sponda
    }
    if (m.y > LENGTH - RADIUS) {
      m.y = LENGTH - RADIUS
      if (m.vy > 0) m.vy = -m.vy * BOUNCE.sponda
    }
    for (const o of data.obstacles) {
      if (o.kind === 'paletto') bounceOff(m, o.at[0], o.at[1], POST_RADIUS, BOUNCE.paletto)
      else {
        const [cx, cy] = nearest(m.x, m.y, o.a, o.b)
        bounceOff(m, cx, cy, BAR_RADIUS, BOUNCE.asse)
      }
    }
  }
  for (let i = 0; i < marbles.length; i++)
    for (let j = i + 1; j < marbles.length; j++) {
      const a = marbles[i]!
      const b = marbles[j]!
      if (a.out || b.out) continue
      const dx = b.x - a.x
      const dy = b.y - a.y
      const d2 = dx * dx + dy * dy
      if (d2 >= 4 * RADIUS * RADIUS) continue
      const d = Math.sqrt(d2)
      const nx = d > 1e-9 ? dx / d : 0
      const ny = d > 1e-9 ? dy / d : 1
      const push = (2 * RADIUS - d) / 2
      a.x -= nx * push
      a.y -= ny * push
      b.x += nx * push
      b.y += ny * push
      const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny
      if (closing < 0) {
        const j2 = (-(1 + BOUNCE.biglia) * closing) / 2
        a.vx -= j2 * nx
        a.vy -= j2 * ny
        b.vx += j2 * nx
        b.vy += j2 * ny
      }
    }
  for (const m of marbles) {
    if (m.out || m.y >= FOUL) continue
    // Torna verso il lancio, o si è fermata prima della riga: cade nella canaletta.
    if (m.vy < 0 || (m.vx === 0 && m.vy === 0)) {
      m.out = true
      m.vx = 0
      m.vy = 0
    }
  }
}

/** Un lancio che rotola un passo alla volta: lo usano il telefono, per farlo vedere, e il server. */
export type Roll = { marbles: Marble[]; tick: number; done: boolean; step(): void }

/** Lancia la prossima biglia con la spinta shot, a biglie ferme. Le biglie di prima non si toccano: si copiano. */
export function rollShot(data: MarbleData, before: Marble[], shot: Shot): Roll {
  const marbles = before.map((m) => ({ ...m }))
  marbles.push({ x: LAUNCH[0], y: LAUNCH[1], vx: shot[0] / 100, vy: shot[1] / 100, out: false })
  const roll: Roll = {
    marbles,
    tick: 0,
    done: false,
    step() {
      if (roll.done) return
      stepAll(data, marbles)
      roll.tick++
      if (!marbles.some(moving)) roll.done = true
      else if (roll.tick >= MAX_ROLL_TICKS) {
        for (const m of marbles) {
          m.vx = 0
          m.vy = 0
          if (m.y < FOUL) m.out = true
        }
        roll.done = true
      }
    },
  }
  return roll
}

/** Un lancio fino in fondo. */
export function rollAll(data: MarbleData, before: Marble[], shot: Shot) {
  const roll = rollShot(data, before, shot)
  while (!roll.done) roll.step()
  return roll
}

/** Tutta la partita rifatta: dove stanno le biglie e quanti passi sono serviti. null se una spinta non vale. */
export function replay(data: MarbleData, { shots }: MarbleMove): { marbles: Marble[]; ticks: number; after: Marble[][] } | null {
  if (shots.length > MARBLES || !shots.every(validShot)) return null
  let marbles: Marble[] = []
  let ticks = 0
  const after: Marble[][] = []
  for (const shot of shots) {
    const roll = rollAll(data, marbles, shot)
    marbles = roll.marbles
    ticks += roll.tick
    after.push(marbles.map((m) => ({ ...m })))
  }
  return { marbles, ticks, after }
}

// ---------------------------------------------------------------- Il punteggio

/** Una biglia persa, o mai lanciata, conta 120 cm: più di qualunque biglia ferma sulla pista. */
export const CAP_MM = 1200
const UNIT_MM = 100
/** Quanto sta lontana una biglia dal centro, in millimetri. */
export function distanceMm({ target: [tx, ty] }: MarbleData, m: Marble | undefined): number {
  if (!m || m.out) return CAP_MM
  const dx = m.x - tx
  const dy = m.y - ty
  return Math.min(CAP_MM, Math.round(Math.sqrt(dx * dx + dy * dy) * UNIT_MM))
}
export const distancesOf = (data: MarbleData, marbles: Marble[]) => Array.from({ length: MARBLES }, (_, i) => distanceMm(data, marbles[i]))

export const WORST_MM = CAP_MM * MARBLES
/** Il punteggio cresce quando si gioca meglio: è WORST_MM meno la distanza totale. */
export const totalMmOf = (score: number) => WORST_MM - score

/** Punteggio: WORST_MM meno i millimetri di tutte le biglie. A parità, vince la biglia più vicina (in decimi di mm). */
export function countMarbles(data: MarbleData, move: MarbleMove): { score: number; tiebreak: number } | null {
  const run = replay(data, move)
  if (!run) return null
  const total = distancesOf(data, run.marbles).reduce((sum, d) => sum + d, 0)
  const [tx, ty] = data.target
  const best = Math.min(
    CAP_MM * 10,
    ...run.marbles.filter((m) => !m.out).map((m) => Math.round(Math.sqrt((m.x - tx) ** 2 + (m.y - ty) ** 2) * UNIT_MM * 10)),
  )
  return { score: WORST_MM - total, tiebreak: CAP_MM * 10 - best }
}

/** Le biglie non si lanciano più in fretta di quanto ci mettono a rotolare. */
export function acceptableMarbles(data: MarbleData, move: MarbleMove, elapsedMs: number) {
  const run = replay(data, move)
  return !!run && run.ticks * TICK_MS <= elapsedMs + 2_000
}

/**
 * La precisione: sulla distanza totale. Cinque biglie non stanno tutte nel centro: una nel mezzo e le altre attaccate
 * intorno fanno già 224 mm. Così, o quasi, è 100.
 */
export const BEST_MM = 230
export const MARBLES_ACCURACY: AccuracyCurve = [
  [WORST_MM - 2200, 0],
  [WORST_MM - 1300, 25],
  [WORST_MM - 800, 50],
  [WORST_MM - 450, 75],
  [WORST_MM - 300, 90],
  [WORST_MM - BEST_MM, 100],
]
export const marblesAccuracy = (score: number) => curveAccuracy(MARBLES_ACCURACY, score)

// ---------------------------------------------------------------- La pista del giorno

const between = (random: () => number, a: number, b: number) => a + (b - a) * random()
const round2 = (n: number) => Math.round(n * 100) / 100
const dist = ([ax, ay]: Point, [bx, by]: Point) => Math.sqrt((ax - bx) ** 2 + (ay - by) ** 2)
/** Quanto spazio occupa un ostacolo: il suo centro e il raggio che lo contiene. */
function bulk(o: Obstacle): { at: Point; r: number } {
  if (o.kind === 'paletto') return { at: o.at, r: POST_RADIUS }
  return { at: [(o.a[0] + o.b[0]) / 2, (o.a[1] + o.b[1]) / 2], r: dist(o.a, o.b) / 2 + BAR_RADIUS }
}

function makeObstacle(random: () => number, at: Point): Obstacle {
  if (random() < 0.55) return { kind: 'paletto', at: [round2(at[0]), round2(at[1])] }
  const half = between(random, 0.55, 1.05)
  const angle = [0, 0.5, -0.5, 1.05, -1.05][Math.floor(random() * 5)]!
  const dx = Math.cos(angle) * half
  const dy = Math.sin(angle) * half
  return { kind: 'asse', a: [round2(at[0] - dx), round2(at[1] - dy)], b: [round2(at[0] + dx), round2(at[1] + dy)] }
}

function fits(o: Obstacle, placed: Obstacle[], target: Point) {
  const { at, r } = bulk(o)
  const ends = o.kind === 'asse' ? [o.a, o.b] : [o.at]
  if (ends.some(([x, y]) => Math.abs(x) > HALF - 0.75 || y < 3.4 || y > LENGTH - 0.9)) return false
  if (dist(at, target) < r + 1.5) return false
  return placed.every((p) => {
    const other = bulk(p)
    return dist(at, other.at) > r + other.r + 2 * RADIUS + 0.2
  })
}

function layout(random: () => number): MarbleData {
  const target: Point = [round2(between(random, -1.2, 1.2)), round2(between(random, 9.6, 11.6))]
  const obstacles: Obstacle[] = []
  // Spesso c'è qualcosa proprio sulla strada dritta verso il centro: servono le sponde o un tiro di lato.
  if (random() < 0.7) {
    const t = between(random, 0.55, 0.75)
    const guard = makeObstacle(random, [
      LAUNCH[0] + (target[0] - LAUNCH[0]) * t + between(random, -0.3, 0.3),
      LAUNCH[1] + (target[1] - LAUNCH[1]) * t,
    ])
    if (fits(guard, obstacles, target)) obstacles.push(guard)
  }
  const want = 4 + Math.floor(random() * 3)
  for (let tries = 0; obstacles.length < want && tries < 200; tries++) {
    const o = makeObstacle(random, [between(random, -HALF + 0.8, HALF - 0.8), between(random, 3.4, LENGTH - 0.9)])
    if (fits(o, obstacles, target)) obstacles.push(o)
  }
  return { target, obstacles }
}

/** Una spinta per andare con angolo e forza dati: l'angolo da dritto in avanti, verso destra se positivo. */
export function shotOf(angle: number, speed: number): Shot {
  return [Math.round(Math.sin(angle) * speed * 100), Math.max(MIN_FORWARD, Math.round(Math.cos(angle) * speed * 100))]
}

/** Il tiro migliore cercato a tentoni: quello che lascia meno millimetri in tutto. */
export function bestShot(data: MarbleData, before: Marble[], fine = 1): { shot: Shot; mm: number } {
  let best = { shot: shotOf(0, 6) as Shot, mm: Infinity }
  const tryShot = (shot: Shot) => {
    if (!validShot(shot)) return
    const { marbles } = rollAll(data, before, shot)
    const mm = marbles.reduce((s, m) => s + distanceMm(data, m), 0)
    if (mm < best.mm) best = { shot, mm }
  }
  for (let a = -1.2; a <= 1.2001; a += 0.06 / fine) for (let v = 3; v <= MAX_SPEED; v += 0.4 / fine) tryShot(shotOf(a, v))
  // Poi si ritocca intorno al migliore.
  const [bx, by] = best.shot
  for (let dx = -24; dx <= 24; dx += 4) for (let dy = -24; dy <= 24; dy += 4) tryShot([bx + dx, by + dy])
  return best
}

/** Si può arrivare vicino al centro con una biglia sola? Se no, la pista si rifà. */
const playable = (data: MarbleData) => bestShot(data, [], 0.5).mm <= 15

export function generateMarbleData(random: () => number = Math.random): MarbleData {
  let data = layout(random)
  for (let tries = 0; tries < 12 && !playable(data); tries++) data = layout(random)
  return playable(data) ? data : { target: data.target, obstacles: [] }
}

/** Un giocatore finto: ogni volta il tiro migliore, sbagliato di quanto dice noise (in centesimi). */
export function autoplay(data: MarbleData, { noise = 0, random = Math.random, shots = MARBLES } = {}): MarbleMove {
  const move: MarbleMove = { shots: [] }
  let marbles: Marble[] = []
  for (let i = 0; i < shots; i++) {
    const { shot } = bestShot(data, marbles, 0.5)
    let wobbled: Shot = [Math.round(shot[0] + (random() * 2 - 1) * noise), Math.round(shot[1] + (random() * 2 - 1) * noise)]
    if (!validShot(wobbled)) wobbled = shot
    move.shots.push(wobbled)
    marbles = rollAll(data, marbles, wobbled).marbles
  }
  return move
}

export const sampleMarbleMoves = (data: MarbleData): MarbleMove[] => [
  { shots: [] },
  { shots: [shotOf(0, 6), shotOf(0.2, 7), shotOf(-0.2, 7), shotOf(0, 9), shotOf(0, 4)] },
  autoplay(data, { noise: 40, shots: 2 }),
]
