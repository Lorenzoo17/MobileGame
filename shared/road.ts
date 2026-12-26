import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Strada libera: una macchina corre da sola, sempre più veloce, su una strada a tre corsie. Si sceglie solo la corsia:
 * va dove sta il dito. Ogni metro è un punto, al primo urto è finita. C'è sempre almeno una corsia da cui passare.
 * Il tempo va a scatti uguali (TICK_MS): con gli stessi tocchi il viaggio viene identico sul telefono e sul server. Per
 * questo qui si usano solo le quattro operazioni, che danno gli stessi numeri dappertutto.
 *
 * y è la strada fatta, in metri; le corsie sono 0, 1 e 2 da sinistra, e x dice dove si è fra una e l'altra.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

export type Lane = 0 | 1 | 2
const LANES: Lane[] = [0, 1, 2]
/** coni, transenna e gomme stanno fermi; il furgone va piano; il taxi va piano e cambia corsia; il pallone viene incontro. */
export type Kind = 'coni' | 'transenna' | 'gomme' | 'furgone' | 'taxi' | 'pallone'
/** meet: a che punto della strada ci si arriva. from: la corsia da cui il taxi si sposta, prima che ci si arrivi. */
export type Obstacle = [kind: Kind, lane: Lane, meet: number, from?: Lane]
/** La velocità: alla partenza, quanto può crescere, e dopo quanti metri è cresciuta della metà. */
export type Pace = { start: number; gain: number; half: number }
export type RoadData = { obstacles: Obstacle[]; pace: Pace }

export const PACE: Pace = { start: 21, gain: 31, half: 1_100 }
export const speedAt = ({ start, gain, half }: Pace, y: number) => start + (gain * y) / (y + half)

/** Quanto è lunga la strada: molto più di quanto si riesca a fare. */
export const LENGTH = 10_000
/** Fin dove si vedono gli ostacoli che si muovono, in metri. */
export const VIEW = 120
/** Quante corsie al secondo si sposta la macchina. */
const SIDE_SPEED = 7.5
/** Ci si tocca se si è più vicini di così, in corsie: nel disegno la macchina è appena più larga, una sfiorata si perdona. */
const TOUCH = 0.56
const CAR_LONG = 3.4
/** Quanto è lungo, e quanto in fretta ci si avvicina: 1 è fermo, meno di 1 va nel nostro verso, più di 1 viene incontro. */
export const KINDS: Record<Kind, { long: number; closing: number }> = {
  coni: { long: 1, closing: 1 },
  transenna: { long: 0.8, closing: 1 },
  gomme: { long: 1.2, closing: 1 },
  furgone: { long: 4.6, closing: 0.72 },
  taxi: { long: 3.6, closing: 0.72 },
  pallone: { long: 1.6, closing: 1.4 },
}
/** Il taxi: quanti secondi prima di arrivarci mette la freccia, comincia a spostarsi e ha finito. */
export const TAXI = { arrow: 2.3, go: 1.5, done: 0.95 }

export const MAX_TURNS = 2_000
export const ROAD_LIMIT_MS = 600_000

/** La precisione dai metri: soglie da ritoccare quando si vedranno partite vere. */
export const ROAD_ACCURACY: AccuracyCurve = [
  [0, 0],
  [400, 20],
  [1_300, 50],
  [3_000, 80],
  [6_000, 100],
]
export const roadAccuracy = (score: number) => curveAccuracy(ROAD_ACCURACY, score)

// ---------------------------------------------------------------- Il viaggio

export type Trip = {
  tick: number
  y: number
  x: number
  /** La corsia scelta, dove la macchina sta andando. */
  lane: Lane
  hit: Kind | null
}
export const START: Trip = { tick: 0, y: 0, x: 1, lane: 1, hit: null }

/** Quanto è avanti alla macchina un ostacolo, in metri: negativo se è già dietro. */
export const aheadOf = ([kind, , meet]: Obstacle, y: number) => (meet - y) * KINDS[kind].closing
/** Dov'è di lato, in corsie: cambia solo per il taxi. */
export function sideOf([, lane, meet, from]: Obstacle, y: number, pace: Pace) {
  if (from === undefined) return lane
  const left = (meet - y) / speedAt(pace, y)
  const t = Math.max(0, Math.min(1, (TAXI.go - left) / (TAXI.go - TAXI.done)))
  return from + (lane - from) * t * t * (3 - 2 * t)
}
/** Per quanti metri di strada, prima e dopo, un ostacolo occupa la sua corsia. */
const reachOf = (kind: Kind) => (CAR_LONG + KINDS[kind].long) / 2 / KINDS[kind].closing
const LONGEST = Math.max(...Object.values(KINDS).map(({ long, closing }) => (CAR_LONG + long) / 2 / closing))

/** Il primo ostacolo da quel punto in poi: sono in ordine di strada. */
export function firstFrom(obstacles: Obstacle[], y: number) {
  let [low, high] = [0, obstacles.length]
  while (low < high) {
    const middle = (low + high) >> 1
    if (obstacles[middle]![2] < y) low = middle + 1
    else high = middle
  }
  return low
}

/** Uno scatto, andando verso quella corsia. */
export function step({ obstacles, pace }: RoadData, trip: Trip, lane: Lane): Trip {
  const y = trip.y + speedAt(pace, trip.y) * DT
  const side = SIDE_SPEED * DT
  const x = Math.abs(lane - trip.x) <= side ? lane : trip.x + (lane > trip.x ? side : -side)
  let hit: Kind | null = null
  for (let i = firstFrom(obstacles, y - LONGEST); i < obstacles.length && obstacles[i]![2] < y + LONGEST; i++) {
    const obstacle = obstacles[i]!
    const [kind, , meet] = obstacle
    if (Math.abs(meet - y) < reachOf(kind) && Math.abs(sideOf(obstacle, y, pace) - x) < TOUCH) hit = kind
  }
  return { tick: trip.tick + 1, y, x, lane, hit }
}

const LAST_TICK = Math.floor(ROAD_LIMIT_MS / TICK_MS) - 120
export const landed = (trip: Trip) => trip.hit !== null || trip.y >= LENGTH || trip.tick >= LAST_TICK

/** Il viaggio intero, scatto per scatto; each vede ogni momento. Dà l'ultimo. */
export function drive(data: RoadData, { turns }: RoadMove, each?: (trip: Trip) => void): Trip {
  let trip = START
  each?.(trip)
  let next = 0
  let last = 0
  let lane: Lane = START.lane
  while (!landed(trip)) {
    while (next < turns.length && trip.tick >= last + (turns[next]! >> 2)) {
      last += turns[next]! >> 2
      lane = (turns[next]! & 3) as Lane
      next++
    }
    trip = step(data, trip, lane)
    each?.(trip)
  }
  return trip
}

export const roadMoveSchema = z.strictObject({
  /** Ogni cambio di corsia: gli scatti dal cambio prima × 4, più la corsia. */
  turns: z.array(z.number().int().min(0).max(160_000)).max(MAX_TURNS),
})
export type RoadMove = z.infer<typeof roadMoveSchema>

/** I metri: chi ne fa gli stessi è pari merito. null se i tocchi non tornano. */
export function countRoad(data: RoadData, move: RoadMove) {
  let lane: number = START.lane
  for (const [i, turn] of move.turns.entries()) {
    // Ogni cambio cambia davvero corsia, e non due volte nello stesso scatto.
    if ((turn & 3) === lane || (turn & 3) === 3 || (i > 0 && turn < 4)) return null
    lane = turn & 3
  }
  return { score: Math.floor(drive(data, move).y), tiebreak: 0 }
}

/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export const acceptableRoad = (data: RoadData, move: RoadMove, elapsedMs: number) =>
  countRoad(data, move) !== null && drive(data, move).tick * TICK_MS <= elapsedMs + 300

// ---------------------------------------------------------------- La strada del giorno

type Random = () => number
const mix = (from: number, to: number, half: number, n: number) => from + ((to - from) * n) / (n + half)
const round1 = (n: number) => Math.round(n * 10) / 10 + 0

/** La difficoltà: i secondi fra una fila e l'altra e quante volte resta libera una corsia sola, dalla prima fila in poi. */
const HARD = { gap: [1.25, 0.12, 36], single: [0.15, 0.9, 30] } as const
/** Da quale fila compaiono gli ostacoli che si muovono, e quanto spesso. */
const MOVING: [kind: Kind, from: number, often: number][] = [
  ['pallone', 20, 0.3],
  ['taxi', 11, 0.45],
  ['furgone', 4, 0.35],
]
const STILL: Kind[] = ['coni', 'transenna', 'gomme']

/** Se due ostacoli nella stessa corsia si attraverserebbero mentre si vedono: il più lento va lasciato fuori. */
function wouldCross(a: Obstacle, b: Obstacle) {
  const [first, then] = a[2] < b[2] ? [a, b] : [b, a]
  const [c, d] = [KINDS[first[0]].closing, KINDS[then[0]].closing]
  if (d >= c) return false
  return (c * d * (then[2] - first[2])) / (c - d) < VIEW
}
const lanesOf = ([, lane, , from]: Obstacle) => (from === undefined ? [lane] : [lane, from])

export function generateRoadData(random: Random = Math.random): RoadData {
  const obstacles: Obstacle[] = []
  const pick = <T>(list: readonly T[]) => list[Math.min(list.length - 1, Math.floor(random() * list.length))]!
  let lane: Lane = START.lane
  /** Dove finisce la fila prima, e da quali corsie si poteva passare. */
  let end = 0
  let free: Lane[] = [lane]
  let y = PACE.start * 2.1
  for (let n = 0; y < LENGTH - 60; n++) {
    // Prima si decide da dove si passa, poi si chiudono le altre corsie: così un passaggio c'è sempre.
    const near = LANES.filter((l) => Math.abs(l - lane) === 1)
    const far = LANES.filter((l) => Math.abs(l - lane) === 2)
    const moves = n === 0 || random() < 0.78
    const open: Lane = !moves ? lane : far.length && random() < 0.25 ? far[0]! : pick(near)
    const others = LANES.filter((l) => l !== open)
    const single = random() < mix(...HARD.single, n)
    const closed = single ? others : [open === lane ? pick(others) : lane]
    const speed = speedAt(PACE, y)
    /** Un taxi solo per fila: due partirebbero dallo stesso posto. */
    let taxi = false
    const row = closed.map((l): Obstacle => {
      for (const [kind, from, often] of MOVING) {
        if (n < from || random() > often || (kind === 'taxi' && taxi)) continue
        // Il taxi parte da una corsia accanto dove non c'è altro: quella libera, se si può, così si capisce dopo da dove passare.
        const start = kind === 'taxi' ? (Math.abs(open - l) === 1 ? open : 1) : undefined
        const made: Obstacle = start === undefined ? [kind, l, y] : [kind, l, y, start]
        const clash = obstacles.slice(-24).some((other) => lanesOf(other).some((a) => lanesOf(made).includes(a)) && wouldCross(other, made))
        if (clash || (start !== undefined && closed.includes(start))) continue
        taxi ||= kind === 'taxi'
        return made
      }
      return [pick(STILL), l, y]
    })
    // Fra una fila e l'altra c'è il tempo di spostarsi, più un pelo, da qualunque corsia si sia passati: niente vicoli ciechi.
    const now = LANES.filter((l) => !closed.includes(l))
    const jump = Math.max(...free.map((a) => Math.min(...now.map((b) => Math.abs(a - b)))))
    const reach = Math.max(...row.map(([kind]) => reachOf(kind)))
    const crossing = (jump / SIDE_SPEED + 0.1) * speed
    const at = round1(jump === 0 ? y : Math.max(y, end + crossing + reach))
    for (const obstacle of row) obstacles.push(obstacle.with(2, at) as Obstacle)
    end = at + reach
    free = now
    lane = open
    y = at + mix(...HARD.gap, n) * (0.85 + 0.3 * random()) * speed
  }
  // Un pallone arriva da lontano: se incontrerebbe qualcosa messo dopo, al suo posto c'è un ostacolo fermo.
  for (let i = obstacles.length - 1; i >= 0; i--) {
    const ball = obstacles[i]!
    if (ball[0] !== 'pallone') continue
    const later = obstacles.slice(i + 1, i + 24)
    if (later.some((other) => lanesOf(other).includes(ball[1]) && wouldCross(ball, other)))
      obstacles[i] = ball.with(0, pick(STILL)) as Obstacle
  }
  return { obstacles, pace: PACE }
}

// ---------------------------------------------------------------- Chi gioca da solo

export type Hand = {
  /** Quanti secondi ci mette a capire una fila. */
  think: number
  /** Di quanto sbaglia il momento, in secondi, e quante volte sbaglia corsia. */
  shake: number
  slip: number
}
const STEADY: Hand = { think: 0, shake: 0, slip: 0 }

/** Un viaggio di qualcuno che guarda una fila alla volta; dopo un tot di metri lascia andare. Serve per le prove. */
export function playRoad(data: RoadData, metres = Infinity, hand: Hand = STEADY, random: Random = Math.random): RoadMove {
  const rows: { at: number; reach: number; free: Lane[] }[] = []
  for (const [kind, lane, meet] of data.obstacles) {
    const row = rows.at(-1)?.at === meet ? rows.at(-1)! : { at: meet, reach: 0, free: [...LANES] }
    if (row !== rows.at(-1)) rows.push(row)
    row.free = row.free.filter((l) => l !== lane)
    row.reach = Math.max(row.reach, reachOf(kind))
  }
  const turns: number[] = []
  let trip = START
  let last = 0
  let lane: Lane = START.lane
  let row = 0
  /** Da quale scatto ha capito la fila; il punto da cui può spostarsi. */
  let ready = 0
  let from = 0
  while (!landed(trip)) {
    const next = rows[row]
    const speed = speedAt(data.pace, trip.y)
    if (next && next.at < metres && (next.at - trip.y) / speed < 2.6) {
      ready ||= trip.tick + Math.ceil(hand.think * (0.7 + 0.6 * random()) * TICKS_PER_SECOND)
      if (trip.tick >= ready && trip.y >= from) {
        const after = rows[row + 1]?.free ?? LANES
        const cost = (l: Lane) => Math.abs(l - lane) + 0.4 * Math.min(...after.map((a) => Math.abs(a - l)))
        let want = next.free.reduce((best, l) => (cost(l) < cost(best) ? l : best))
        if (random() < hand.slip) want = LANES[Math.floor(random() * 3)]!
        if (want !== lane && turns.length < MAX_TURNS && (trip.tick > last || !turns.length)) {
          turns.push((trip.tick - last) * 4 + want)
          last = trip.tick
          lane = want
        }
        // Per la fila dopo ci si sposta appena passata questa, un po' prima o un po' dopo.
        from = next.at + next.reach + (0.02 + hand.shake * (random() * 1.6 - 0.35)) * speed
        ready = 0
        row++
      }
    }
    trip = step(data, trip, lane)
  }
  return { turns }
}

export const sampleRoadMoves = (data: RoadData): RoadMove[] => [
  playRoad(data),
  ...[2_000, 700, 200].map((metres) => playRoad(data, metres)),
  { turns: [] },
]
