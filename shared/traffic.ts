import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Ingorgo alla fiera: un viale a due corsie attraversato da una strada, dalle strisce pedonali e dal binario del trenino.
 * I veicoli vanno dritti da soli e si mettono in coda dietro a chi è fermo; toccandone uno lo si ferma o lo si fa ripartire.
 * I pedoni non si fermano mai. La partita finisce al primo scontro, o quando fuori da una corsia aspettano in troppi.
 *
 * Il telefono manda solo quale veicolo si è toccato e quando; il server rifà tutto il traffico a scatti.
 * Le misure sono in millesimi di quadretto e i conti tutti con numeri interi: escono uguali dappertutto.
 */

export const TICKS_PER_SECOND = 30
export const TICK_MS = 1000 / TICKS_PER_SECOND
const seconds = (s: number) => Math.round(s * TICKS_PER_SECOND)

/** L'incrocio: largo 11 quadretti e lungo 18, con il centro in mezzo. */
export const WIDTH = 11_000
export const LENGTH = 18_000

/** Una corsia: lungo quale asse corre, dove sta sull'altro, e da che parte si va. */
export type LaneInfo = { axis: 'x' | 'y'; at: number; dir: 1 | -1; length: number }
const down = { axis: 'y', length: LENGTH } as const
const across = { axis: 'x', length: WIDTH } as const
/** Il viale (giù e su), la strada (verso destra e verso sinistra), il binario, le strisce nei due sensi. */
export const LANES: readonly LaneInfo[] = [
  { ...down, at: -750, dir: -1 },
  { ...down, at: 750, dir: 1 },
  { ...across, at: 3_300, dir: 1 },
  { ...across, at: 4_750, dir: -1 },
  { ...across, at: -4_000, dir: 1 },
  { ...across, at: 300, dir: 1 },
  { ...across, at: -300, dir: -1 },
]
const TRACK = 4
const isZebra = (lane: number) => lane > TRACK

export const KINDS = ['auto', 'bici', 'furgone', 'kart', 'trenino', 'persona'] as const
export type Kind = (typeof KINDS)[number]
/** Lunghezza, larghezza, e quanto va veloce a ogni scatto. */
export const SIZES: Record<Kind, { long: number; wide: number; speed: number }> = {
  auto: { long: 1_600, wide: 950, speed: 72 },
  bici: { long: 1_250, wide: 480, speed: 56 },
  furgone: { long: 2_100, wide: 1_050, speed: 60 },
  kart: { long: 1_250, wide: 850, speed: 98 },
  trenino: { long: 4_300, wide: 950, speed: 54 },
  persona: { long: 450, wide: 450, speed: 36 },
}
/** Quanto si rallenta e quanto si riprende velocità a ogni scatto. */
const BRAKE = 12
const PUSH = 5
/** Quanto spazio resta fra chi è in coda. */
const GAP = 300
/** Due veicoli che si sfiorano appena non si sono scontrati: si toglie questo a ogni lato. */
const GRAZE = 60

/** Con quanti veicoli fuori dalla stessa corsia è ingorgo. */
export const JAM = 3

export type Arrival = {
  /** Dopo quanti scatti da quello prima arriva. */
  gap: number
  lane: number
  kind: Kind
}
export type TrafficData = { traffic: Arrival[] }

/** Un tocco: quanti scatti dopo quello prima, e quale veicolo (la posizione in traffic). */
export type Tap = [wait: number, n: number]
export type TrafficMove = { taps: Tap[] }

/** Quanto traffico è pronto: molto più di quanto se ne riesca a smaltire. */
export const ARRIVALS = 500
export const TRAFFIC_LIMIT_MS = 12 * 60_000
const MAX_TICKS = TRAFFIC_LIMIT_MS / TICK_MS
const MAX_TAPS = 4_000

export const trafficMoveSchema: z.ZodType<TrafficMove> = z.strictObject({
  taps: z
    .array(
      z.tuple([
        z.int().min(0).max(MAX_TICKS),
        z
          .int()
          .min(0)
          .max(ARRIVALS * 2),
      ]),
    )
    .max(MAX_TAPS),
})

// ---------------------------------------------------------------- Il traffico, uno scatto alla volta

/** Chi è sull'incrocio: quanta strada ha fatto il muso dall'inizio della corsia, e a che velocità va. */
export type Car = { n: number; kind: Kind; lane: number; pos: number; v: number; held: boolean; since: number }
export type End = { why: 'scontro'; a: number; b: number } | { why: 'coda'; lane: number }

export type World = {
  tick: number
  /** In ordine di arrivo: su una corsia, chi viene prima sta davanti. */
  cars: Car[]
  /** Per ogni corsia, chi aspetta fuori: quale e da quando. */
  outside: { n: number; since: number }[][]
  next: number
  nextAt: number
  /** Chi è passato, in ordine, e quanti scatti hanno perso in tutto. */
  gone: number[]
  lost: number
  over: End | null
}

export const opening = ({ traffic }: TrafficData): World => ({
  tick: 0,
  cars: [],
  outside: LANES.map(() => []),
  next: 0,
  nextAt: traffic[0]?.gap ?? Infinity,
  gone: [],
  lost: 0,
  over: null,
})

/** Il rettangolo che occupa, in millesimi: da x0 a x1 e da y0 a y1 (y cresce verso il fondo). */
export function boxOf({ kind, lane, pos }: Pick<Car, 'kind' | 'lane' | 'pos'>) {
  const { axis, at, dir, length } = LANES[lane]!
  const { long, wide } = SIZES[kind]
  const front = dir * (pos - length / 2)
  const rear = front - dir * long
  const along = [Math.min(front, rear), Math.max(front, rear)] as const
  const side = [at - wide / 2, at + wide / 2] as const
  const [x, y] = axis === 'x' ? [along, side] : [side, along]
  return { x0: x[0], x1: x[1], y0: y[0], y1: y[1] }
}

/** I primi due che si toccano. Sulla stessa strada non succede mai: chi sta dietro si ferma da solo. */
function crashOf(cars: Car[]): End | null {
  const boxes = cars.map((car) => ({ car, box: boxOf(car), axis: LANES[car.lane]!.axis }))
  for (const a of boxes) {
    if (a.axis !== 'y') continue
    for (const b of boxes) {
      if (b.axis !== 'x') continue
      if (
        a.box.x0 + GRAZE < b.box.x1 - GRAZE &&
        b.box.x0 + GRAZE < a.box.x1 - GRAZE &&
        a.box.y0 + GRAZE < b.box.y1 - GRAZE &&
        b.box.y0 + GRAZE < a.box.y1 - GRAZE
      )
        return { why: 'scontro', a: a.car.n, b: b.car.n }
    }
  }
  return null
}

export function step(data: TrafficData, before: World): World {
  if (before.over) return before
  const world = { ...before, tick: before.tick + 1, cars: [] as Car[] }
  const { tick } = world
  while (world.next < data.traffic.length && tick >= world.nextAt) {
    const { lane } = data.traffic[world.next]!
    world.outside = world.outside.map((queue, i) => (i === lane ? [...queue, { n: world.next, since: tick }] : queue))
    world.next++
    world.nextAt += data.traffic[world.next]?.gap ?? Infinity
  }

  /** Dove finisce l'ultimo di ogni corsia. */
  const rear: (number | undefined)[] = []
  for (const car of before.cars) {
    const { long, speed } = SIZES[car.kind]
    const ahead = rear[car.lane]
    let v = car.held ? Math.max(0, car.v - BRAKE) : Math.min(speed, car.v + PUSH)
    // Più si è vicini a chi sta davanti, più si va piano: ci si ferma dietro senza toccarlo.
    if (ahead !== undefined) v = Math.min(v, Math.max(0, Math.ceil((ahead - GAP - car.pos) / 4)))
    const pos = car.pos + v
    if (pos - long > LANES[car.lane]!.length) {
      if (car.kind === 'persona') continue
      world.gone = [...world.gone, car.n]
      world.lost += Math.max(0, tick - car.since - Math.ceil((LANES[car.lane]!.length + long) / speed))
      continue
    }
    world.cars.push({ ...car, pos, v })
    rear[car.lane] = pos - long
  }

  world.outside.forEach((queue, lane) => {
    const first = queue[0]
    if (!first || (rear[lane] ?? Infinity) < GAP * 2) return
    const { kind } = data.traffic[first.n]!
    world.cars.push({ n: first.n, kind, lane, pos: 0, v: SIZES[kind].speed, held: false, since: first.since })
    world.outside = world.outside.map((q, i) => (i === lane ? q.slice(1) : q))
  })

  world.over = crashOf(world.cars)
  const jammed = world.outside.findIndex((queue, lane) => !isZebra(lane) && queue.length >= JAM)
  if (!world.over && jammed >= 0) world.over = { why: 'coda', lane: jammed }
  return world
}

/** Ferma o fa ripartire un veicolo. null se non c'è, se è un pedone, o se è finita. */
export function tap(world: World, n: number): World | null {
  const car = world.cars.find((c) => c.n === n)
  if (!car || car.kind === 'persona' || world.over) return null
  return { ...world, cars: world.cars.map((c) => (c === car ? { ...c, held: !c.held } : c)) }
}

/** Fin dove si può sbagliare mira: il dito è più grosso di una bici. */
const REACH = 900
/** Il veicolo toccato in un punto dell'incrocio, o quello più vicino. */
export function carAt(world: World, x: number, y: number): Car | null {
  let best: { car: Car; far: number } | null = null
  for (const car of world.cars) {
    if (car.kind === 'persona') continue
    const { x0, x1, y0, y1 } = boxOf(car)
    const far = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1))
    if (far <= REACH && (!best || far < best.far)) best = { car, far }
  }
  return best?.car ?? null
}

/** Rifà tutta la partita: dopo l'ultimo tocco il traffico va avanti da solo fino alla fine. null se un tocco non era possibile. */
export function replay(data: TrafficData, move: TrafficMove): World | null {
  let world = opening(data)
  for (const [wait, n] of move.taps) {
    for (let i = 0; i < wait && !world.over; i++) world = step(data, world)
    const next = tap(world, n)
    if (!next) return null
    world = next
  }
  while (!world.over && world.tick < MAX_TICKS) world = step(data, world)
  return world
}

/** Quanto ha aspettato in media chi è passato, in millesimi di secondo. */
export const meanWaitMs = ({ gone, lost }: Pick<World, 'gone' | 'lost'>) => (gone.length ? Math.round((lost * TICK_MS) / gone.length) : 0)

const TIEBREAK_TOP = 1_000_000
/** Un punto a veicolo passato; a parità vince chi ha fatto aspettare meno. */
export function countTraffic(data: TrafficData, move: TrafficMove) {
  const end = replay(data, move)
  return end && { score: end.gone.length, tiebreak: Math.max(0, TIEBREAK_TOP - meanWaitMs(end)) }
}

/** L'ultimo tocco non può essere più avanti del tempo passato davvero (con un po' di margine per la rete). */
export function acceptableTraffic(data: TrafficData, move: TrafficMove, elapsedMs: number) {
  const ticks = move.taps.reduce((sum, [wait]) => sum + wait, 0)
  return ticks * TICK_MS <= elapsedMs + 1_500 && replay(data, move) !== null
}

export const TRAFFIC_ACCURACY: AccuracyCurve = [
  [0, 0],
  [10, 25],
  [30, 50],
  [60, 70],
  [100, 90],
  [150, 100],
]
export const trafficAccuracy = (score: number) => curveAccuracy(TRAFFIC_ACCURACY, score)

// ---------------------------------------------------------------- Il traffico del giorno

type Random = () => number

/** Da che arrivo compare ogni cosa: una novità alla volta, mentre il ritmo sale piano. */
export const DEBUTS = { lanes: [0, 5, 1, 9, 16], bici: 7, furgone: 12, persona: 20, kart: 26 }
/** Quanti veicoli al secondo arrivano, dopo n: sale sempre dello stesso poco. */
export const flowOf = (n: number) => 0.55 + 0.007 * n
/** Quanto traffico tocca a ogni corsia: il viale, la strada, il binario. */
const SHARE = [1, 1, 0.95, 0.95, 0.4]

const pick = <T>(random: Random, options: readonly (readonly [T, number])[]): T => {
  let left = random() * options.reduce((sum, [, weight]) => sum + weight, 0)
  for (const [value, weight] of options) if ((left -= weight) < 0) return value
  return options.at(-1)![0]
}

export function generateTrafficData(random: Random = Math.random): TrafficData {
  const traffic: Arrival[] = []
  /** Quanti veicoli fa è arrivato l'ultimo di ogni corsia: chi manca da più tempo passa più facilmente. */
  const idle = SHARE.map(() => 1)
  let walkers = DEBUTS.persona
  for (let n = 0; traffic.length < ARRIVALS; n++) {
    const lane = pick(
      random,
      SHARE.flatMap((share, l) => (n >= DEBUTS.lanes[l]! ? [[l, share * Math.min(6, idle[l]!) ** 1.5] as const] : [])),
    )
    idle.forEach((_, l) => (idle[l] = l === lane ? 0.35 : idle[l]! + 1))
    const kind: Kind =
      lane === TRACK
        ? 'trenino'
        : pick<Kind>(random, [
            ['auto', 5],
            ['bici', n >= DEBUTS.bici ? 2 : 0],
            ['furgone', n >= DEBUTS.furgone ? 1.6 : 0],
            ['kart', n >= DEBUTS.kart ? 1.8 : 0],
          ])
    const gap = n ? seconds((0.75 + 0.5 * random()) / flowOf(n)) : seconds(0.4)
    traffic.push({ gap, lane, kind })
    if (n >= walkers) {
      // Un gruppetto che attraversa, tutti dalla stessa parte.
      const side = random() < 0.5 ? TRACK + 1 : TRACK + 2
      const group = 1 + Math.floor(random() * 3)
      for (let i = 0; i < group; i++) traffic.push({ gap: i ? seconds(0.75) : seconds(0.3), lane: side, kind: 'persona' })
      walkers = n + 7 + Math.floor(random() * 4)
    }
  }
  return { traffic: traffic.slice(0, ARRIVALS) }
}

// ---------------------------------------------------------------- Il vigile finto, per le prove

/** Come andrà se non si tocca più niente per un po': quando ci si scontra e chi. */
function foresee(data: TrafficData, world: World, ticks: number) {
  let next = world
  for (let i = 0; i < ticks && !next.over; i++) next = step(data, next)
  return next.over?.why === 'scontro' ? { at: next.tick, ...next.over } : null
}

/** Cosa toccherebbe adesso chi guarda avanti di tanti secondi: ferma chi rischia, fa ripartire chi può. */
export function decide(data: TrafficData, world: World, sight: number): number | null {
  const ticks = seconds(sight)
  const held = world.cars.filter((c) => c.held)
  const danger = foresee(data, world, ticks)
  if (!danger) {
    // Prima le corsie con più gente che aspetta fuori.
    const urgent = [...held].sort((a, b) => world.outside[b.lane]!.length - world.outside[a.lane]!.length || a.since - b.since)
    return urgent.find((c) => !foresee(data, tap(world, c.n)!, ticks))?.n ?? null
  }
  let choice: number | null = null
  let best = danger.at
  for (const n of [danger.a, danger.b, ...held.map((c) => c.n)]) {
    const tried = tap(world, n)
    if (!tried) continue
    const at = foresee(data, tried, ticks)?.at ?? Infinity
    if (at > best) [best, choice] = [at, n]
  }
  return choice
}

type Skill = {
  /** Secondi fra un tocco e l'altro, e quanto lontano guarda. */
  pace?: number
  sight?: number
  /** Quante volte su una si distrae. */
  slip?: number
  /** Dopo quanti veicoli passati smette. */
  stop?: number
  random?: Random
}
/** Guarda avanti: ferma chi sta per scontrarsi, e fa ripartire chi è fermo appena la strada è libera. */
export function playTraffic(
  data: TrafficData,
  { pace = 0.45, sight = 2.6, slip = 0, stop = Infinity, random = Math.random }: Skill = {},
): TrafficMove {
  const taps: Tap[] = []
  let world = opening(data)
  let mark = 0
  let ready = 0
  while (!world.over && world.tick < MAX_TICKS && world.gone.length < stop) {
    world = step(data, world)
    if (world.tick < ready || world.tick % 3 || world.over) continue
    ready = world.tick + seconds(pace / 3)
    if (slip && random() < slip) {
      ready = world.tick + seconds(pace * 2)
      continue
    }
    const choice = decide(data, world, sight)
    if (choice === null) continue
    taps.push([world.tick - mark, choice])
    mark = world.tick
    world = tap(world, choice)!
    ready = world.tick + seconds(pace)
  }
  return { taps }
}

export const sampleTrafficMoves = (data: TrafficData): TrafficMove[] => {
  const good = playTraffic(data, { stop: 40 })
  return [good, { taps: good.taps.slice(0, 12) }, { taps: good.taps.slice(0, 6) }, { taps: good.taps.slice(0, 2) }, { taps: [] }]
}
