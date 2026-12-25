import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Giù per il fiume: una canoa scende da sola con la corrente, sempre più veloce. Ogni tocco è una pagaiata che la
 * gira verso il dito; senza pagaiate si raddrizza piano. Ogni metro è un punto, al primo urto è finita.
 * Il tempo va a scatti uguali (TICK_MS): con le stesse pagaiate la discesa viene identica sul telefono e sul server.
 *
 * Le misure sono in metri: x va da sinistra a destra, y è la strada fatta lungo il fiume. Gli angoli sono in radianti,
 * zero è dritto in avanti e il più è verso destra.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

/** Quanto è lungo il fiume: molto più di quanto si riesca a scendere. */
export const LENGTH = 1_200
/** Ogni quanti metri è segnato il letto del fiume, e da dove comincia (un pezzo dietro la partenza, per il disegno). */
export const NODE = 4
export const SOURCE = -16

export type ObstacleKind = 'sasso' | 'tronco' | 'papera'
/**
 * Un ostacolo. half è la metà della sua larghezza (un tronco è lungo e sottile, un sasso è tondo e half è il raggio).
 * Le papere nuotano avanti e indietro: swing è quanto si spostano dal punto di mezzo, phase da dove partono.
 */
export type Obstacle = { kind: ObstacleKind; x: number; y: number; half: number; swing?: number; phase?: number }
/** La corrente: quanto va alla partenza, quanto può crescere, e in quanti metri cresce (più è basso, prima accelera). */
export type Flow = { start: number; gain: number; metres: number }
/**
 * river: per ogni segno il centro del fiume e la metà della sua larghezza. La corrente sta nei dati, così chi la ritocca
 * non cambia le discese già fatte; i primi fiumi non l'avevano e tengono la loro (FIRST_FLOW).
 */
export type CanoeData = { river: [center: number, half: number][]; obstacles: Obstacle[]; flow?: Flow }
/**
 * Le pagaiate: per ognuna quanti scatti sono passati dalla precedente (la prima dalla partenza),
 * con il meno se gira a sinistra e il più se gira a destra.
 */
export type CanoeMove = { strokes: number[] }
export type Side = 1 | -1

/** Due pagaiate non possono essere più vicine di così, in scatti: il telefono ignora i tocchi in mezzo. */
export const MIN_GAP = 5
export const MAX_STROKES = 1_500

/** La precisione: metri fatti → percentuale. Si ritocca qui. */
export const CANOE_ACCURACY: AccuracyCurve = [
  [0, 0],
  [30, 20],
  [90, 50],
  [180, 80],
  [320, 100],
]
export const canoeAccuracy = (score: number) => curveAccuracy(CANOE_ACCURACY, score)

// ---------------------------------------------------------------- Il fiume

/** Quanto è cresciuta la difficoltà a una certa distanza: da 0 alla partenza verso 1, senza arrivarci mai. */
const grown = (y: number, metres: number) => 1 - Math.exp(-Math.max(0, y) / metres)
/** La corrente dei fiumi nuovi: si ritocca qui. */
export const FLOW: Flow = { start: 4.1, gain: 4.4, metres: 180 }
const FIRST_FLOW: Flow = { start: 3.4, gain: 4.6, metres: 300 }
/** La corrente a una certa distanza, in metri al secondo. */
export function currentAt({ flow = FIRST_FLOW }: Pick<CanoeData, 'flow'>, y: number) {
  return flow.start + flow.gain * grown(y, flow.metres)
}

const nodeAt = ({ river }: CanoeData, i: number) => river[Math.max(0, Math.min(river.length - 1, i))]!

/** Il letto del fiume a una certa distanza: centro, metà larghezza e quanto piega (di lato per ogni metro). */
export function bedAt(data: CanoeData, y: number) {
  const at = (y - SOURCE) / NODE
  const i = Math.floor(at)
  const t = at - i
  const [a, b, c, d] = [nodeAt(data, i - 1), nodeAt(data, i), nodeAt(data, i + 1), nodeAt(data, i + 2)]
  // Una curva morbida che passa da ogni segno (Catmull-Rom).
  const curve = (k: 0 | 1) => {
    const [p0, p1, p2, p3] = [a[k], b[k], c[k], d[k]]
    const [m, q, r] = [p2 - p0, 2 * p0 - 5 * p1 + 4 * p2 - p3, 3 * p1 - p0 - 3 * p2 + p3]
    return { value: p1 + 0.5 * t * (m + t * (q + t * r)), slope: (0.5 * (m + t * (2 * q + 3 * t * r))) / NODE }
  }
  const middle = curve(0)
  return { center: middle.value, half: curve(1).value, slope: middle.slope }
}

/** Dov'è un ostacolo in un certo momento: solo le papere si muovono. */
const DUCK_PERIOD = 3.4
export const obstacleX = ({ x, swing = 0, phase = 0 }: Obstacle, tick: number) =>
  swing ? x + swing * Math.sin(2 * Math.PI * ((tick * DT) / DUCK_PERIOD + phase)) : x
/** Da che parte guarda una papera. */
export const duckFaces = ({ phase = 0 }: Obstacle, tick: number): Side =>
  Math.cos(2 * Math.PI * ((tick * DT) / DUCK_PERIOD + phase)) >= 0 ? 1 : -1

// ---------------------------------------------------------------- La canoa

export type Canoe = {
  tick: number
  x: number
  y: number
  angle: number
  /** Quanto in fretta sta girando. */
  spin: number
  /** La spinta dell'ultima pagaiata, oltre alla corrente. */
  push: number
}
export type Hit = ObstacleKind | 'sponda'

export const START: Canoe = { tick: 0, x: 0, y: 0, angle: 0, spin: 0, push: 0 }
/** Lo scafo, per gli urti: tre cerchi in fila. Nel disegno la canoa è appena più grande, così si perdona una sfiorata. */
const HULL = [-0.72, 0, 0.72]
const HULL_RADIUS = 0.36
const LOG_RADIUS = 0.3

const TURN = 1.75
const TURN_FADE = 0.17
const STRAIGHTEN = 1.5
const MAX_ANGLE = 1.1

/** Uno scatto di tempo; side è la pagaiata data proprio adesso. */
export function advance(data: Pick<CanoeData, 'flow'>, canoe: Canoe, side: Side | 0 = 0): Canoe {
  const spin = (canoe.spin + side * TURN) * Math.exp(-DT / TURN_FADE)
  const push = (canoe.push + (side ? 0.7 : 0)) * Math.exp(-DT / 0.5)
  const angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, (canoe.angle + spin * DT) * Math.exp(-DT / STRAIGHTEN)))
  // Alla partenza la corrente la prende piano piano.
  const speed = (currentAt(data, canoe.y) + push) * Math.min(1, 0.15 + (canoe.tick * DT) / 1.5)
  return {
    tick: canoe.tick + 1,
    x: canoe.x + Math.sin(angle) * speed * DT,
    y: canoe.y + Math.cos(angle) * speed * DT,
    angle,
    spin,
    push,
  }
}

/** Contro cosa sta sbattendo la canoa, se sta sbattendo. */
export function hitOf(data: CanoeData, { x, y, angle, tick }: Canoe): Hit | null {
  const sin = Math.sin(angle)
  const cos = Math.cos(angle)
  for (const obstacle of data.obstacles) {
    if (Math.abs(obstacle.y - y) > 2.6) continue
    const ox = obstacleX(obstacle, tick)
    for (const d of HULL) {
      const [hx, hy] = [x + sin * d, y + cos * d]
      const log = obstacle.kind === 'tronco'
      // Un tronco è un bastone: conta la distanza dal suo punto più vicino.
      const dx = log ? Math.max(0, Math.abs(hx - ox) - (obstacle.half - LOG_RADIUS)) : hx - ox
      if (Math.hypot(dx, hy - obstacle.y) < HULL_RADIUS + (log ? LOG_RADIUS : obstacle.half)) return obstacle.kind
    }
  }
  for (const d of HULL) {
    const [hx, hy] = [x + sin * d, y + cos * d]
    const { center, half, slope } = bedAt(data, hy)
    if ((half - Math.abs(hx - center)) / Math.hypot(1, slope) < HULL_RADIUS) return 'sponda'
  }
  return null
}

export type Run = { trace: Canoe[]; hit: Hit | null }

/** La discesa intera, scatto per scatto, fino all'urto (o alla fine del fiume: hit è null). */
export function descend(data: CanoeData, { strokes }: CanoeMove): Run {
  const trace = [START]
  let canoe = START
  let next = 0
  let due = strokes.length ? Math.abs(strokes[0]!) : Infinity
  while (canoe.y < LENGTH) {
    let side: Side | 0 = 0
    if (canoe.tick === due) {
      side = strokes[next]! > 0 ? 1 : -1
      next++
      due = next < strokes.length ? due + Math.abs(strokes[next]!) : Infinity
    }
    canoe = advance(data, canoe, side)
    trace.push(canoe)
    const hit = hitOf(data, canoe)
    if (hit) return { trace, hit }
  }
  return { trace, hit: null }
}

/** I metri fatti; a parità, i centimetri in più. */
export function countCanoe(data: CanoeData, move: CanoeMove) {
  if (move.strokes.some((gap, i) => i > 0 && Math.abs(gap) < MIN_GAP)) return null
  const y = Math.max(0, Math.min(LENGTH, descend(data, move).trace.at(-1)!.y))
  return { score: Math.floor(y), tiebreak: Math.floor((y % 1) * 100) }
}

export const canoeMoveSchema = z.strictObject({
  strokes: z
    .array(
      z
        .number()
        .int()
        .min(-40_000)
        .max(40_000)
        .refine((n) => n !== 0),
    )
    .max(MAX_STROKES),
})

/** Il tempo lo conta il server: nessuno può essere già sceso fin lì se non è ancora passato. */
export const acceptableCanoe = (data: CanoeData, move: CanoeMove, elapsedMs: number) =>
  countCanoe(data, move) !== null && descend(data, move).trace.at(-1)!.tick * TICK_MS <= elapsedMs + 300

/** Alla velocità più bassa, di traverso tutto il tempo, il fiume finirebbe comunque prima. */
export const CANOE_LIMIT_MS = 480_000

// ---------------------------------------------------------------- Il fiume del giorno

type Random = () => number
/** Due decimali; il + 0 toglie lo zero con il meno, che in JSON non sopravvive. */
const round2 = (n: number) => Math.round(n * 100) / 100 + 0
const between = (random: Random, a: number, b: number) => a + (b - a) * random()

/** Com'è fatto il fiume a una certa distanza: più stretto, più curve, più ostacoli e passaggi più piccoli. */
export function riverRules(y: number) {
  const k = grown(y, 180)
  return { half: 3.9 - 1.1 * k, bend: 0.18 + 0.35 * k, every: 13.5 - 6.7 * k, passage: 3 - 0.95 * k, ducks: y > 50 ? 0.3 : 0 }
}

/** Il letto: cambia direzione ogni pochi segni, senza allontanarsi troppo dal mezzo. */
function makeRiver(random: Random): CanoeData['river'] {
  const river: CanoeData['river'] = []
  let [center, slope, goal, left] = [0, 0, 0, 0]
  for (let y = SOURCE; y <= LENGTH + 60; y += NODE) {
    const { half, bend } = riverRules(y)
    river.push([round2(center), round2(y < 12 ? half : half + between(random, -0.25, 0.25))])
    if (y < 8) continue
    if (left-- <= 0) {
      left = 1 + Math.floor(random() * 4)
      // Si alternano le curve; lontano dal mezzo si torna indietro.
      const side = Math.abs(center) > 9 ? -Math.sign(center) : -Math.sign(slope) || (random() < 0.5 ? 1 : -1)
      goal = side * bend * between(random, 0.35, 1)
    }
    slope += (goal - slope) * 0.6
    center += slope * NODE
  }
  return river
}

/** Gli ostacoli: ognuno lascia da una parte un passaggio largo quanto basta. */
function makeObstacles(river: CanoeData['river'], random: Random): Obstacle[] {
  const data = { river, obstacles: [] }
  const list: Obstacle[] = []
  let y = 19
  while (y < LENGTH) {
    const { every, passage, ducks } = riverRules(y)
    const { center, half } = bedAt(data, y)
    const side = random() < 0.5 ? 1 : -1
    const free = 2 * half - passage
    const at = { y: round2(y) }
    const kind = random()
    if (kind < ducks) {
      // Una papera nuota solo dalla sua parte: il passaggio resta libero.
      const [radius, room] = [0.42, Math.max(0.5, free - 0.84)]
      const swing = Math.min(1.1, room / 2)
      const x = center + side * (half - radius - swing)
      list.push({ kind: 'papera', ...at, x: round2(x), half: radius, swing: round2(swing), phase: round2(random()) })
    } else if (kind < ducks + 0.33) {
      // Un tronco incastrato in una sponda.
      const [from, to] = [half + 0.5, half - free]
      list.push({ kind: 'tronco', ...at, x: round2(center + side * ((from + to) / 2)), half: round2((from - to) / 2) })
    } else if (kind < ducks + 0.5 && free > 1.4) {
      // Una porta: due sassi, si passa in mezzo.
      const middle = between(random, -0.6, 0.6)
      for (const s of [1, -1] as const) {
        const radius = round2(Math.min(0.85, Math.max(0.45, (half - s * middle - passage / 2) / 2)))
        list.push({ kind: 'sasso', ...at, x: round2(center + middle + s * (passage / 2 + radius)), half: radius })
      }
    } else {
      const radius = Math.min(between(random, 0.5, 0.95), free / 2)
      const far = half - passage - radius
      list.push({ kind: 'sasso', ...at, x: round2(center + side * between(random, Math.min(0, far), far)), half: round2(radius) })
    }
    y += every * between(random, 0.8, 1.2)
  }
  return list
}

/** Dove conviene passare accanto a ogni ostacolo, contando dal centro del fiume: in mezzo al varco più largo. */
function passages(data: CanoeData): { y: number; offset: number }[] {
  const rows = new Map<number, Obstacle[]>()
  for (const o of data.obstacles) rows.set(o.y, [...(rows.get(o.y) ?? []), o])
  return [...rows].map(([y, row]) => {
    const { center, half } = bedAt(data, y)
    const blocked = row
      .map(({ x, half: h, swing = 0 }) => [x - center - h - swing, x - center + h + swing] as const)
      .sort((a, b) => a[0] - b[0])
    let [from, best, offset] = [-half, -1, 0]
    for (const [a, b] of [...blocked, [half, half] as const]) {
      if (a - from > best) [best, offset] = [a - from, (a + from) / 2]
      from = Math.max(from, b)
    }
    return { y, offset }
  })
}

/**
 * Un canoista che guarda avanti e pagaia verso il passaggio giusto. Da until in poi non tocca più la pagaia.
 * Serve a controllare che il fiume si possa scendere, e per le partite di esempio.
 */
export function paddle(data: CanoeData, until = LENGTH): CanoeMove {
  return { strokes: pilot(data, until).strokes }
}

/** Il canoista a un certo punto della discesa: da qui può ripartire. */
type Pilot = { canoe: Canoe; last: number; strokes: number[] }
const READY: Pilot = { canoe: START, last: 0, strokes: [] }

/** La discesa del canoista, da dove gli si dice; `stops` sono i punti da cui può ripartire, uno ogni tanto. */
function pilot(data: CanoeData, until: number, from = READY) {
  const ways = [{ y: 8, offset: 0 }, ...passages(data)]
  const strokes = [...from.strokes]
  const stops: Pilot[] = []
  let { canoe, last } = from
  let way = 0
  const goalAt = (y: number) => {
    while (way + 1 < ways.length && ways[way + 1]!.y + 0.9 < y) way++
    const [a, b] = [ways[way]!, ways[way + 1]]
    const t = b ? Math.max(0, Math.min(1, (y - a.y - 0.9) / Math.max(0.5, b.y - a.y - 1.8))) : 0
    return bedAt(data, y).center + a.offset + ((b?.offset ?? 0) - a.offset) * t
  }
  let hit: Hit | null = null
  while (canoe.y < until && !(hit = canoe.tick > 0 ? hitOf(data, canoe) : null)) {
    if (canoe.tick % STOP_EVERY === 0) stops.push({ canoe, last, strokes: [...strokes] })
    const ahead = 0.9 + currentAt(data, canoe.y) * 0.22
    const goal = Math.atan2(goalAt(canoe.y + ahead) - canoe.x, ahead)
    const off = goal - canoe.angle - canoe.spin * TURN_FADE
    const ready = canoe.tick - last >= (strokes.length ? MIN_GAP + 2 : 1) && strokes.length < MAX_STROKES
    const side = ready && Math.abs(off) > TURN * TURN_FADE * 0.55 ? (off > 0 ? 1 : -1) : 0
    if (side) {
      strokes.push(side * (canoe.tick - last))
      last = canoe.tick
    }
    canoe = advance(data, canoe, side)
  }
  return { strokes, stops, y: canoe.y, hit }
}
const STOP_EVERY = 60

/**
 * Il fiume del giorno. Ogni fiume si prova con il canoista: dove sbatte si toglie un ostacolo (o si allarga il letto)
 * finché non arriva in fondo. Così si può sempre scendere tutto.
 */
export function generateCanoeData(random: Random = Math.random): CanoeData {
  const river = makeRiver(random)
  const data: CanoeData = { river, obstacles: makeObstacles(river, random), flow: FLOW }
  let stops = [READY]
  for (let tries = 0; tries < 300; tries++) {
    // Più indietro di così il ritocco non cambia niente: si riparte da lì, non dalla sorgente.
    const run = pilot(data, LENGTH, stops.at(-1))
    const { y, hit } = run
    if (!hit) break
    const before = data.obstacles.findLast((o) => o.y < y - 24)?.y ?? 0
    stops = [...stops.slice(0, -1), ...run.stops].filter((stop) => stop.canoe.y < before - 4)
    if (!stops.length) stops = [READY]
    if (hit === 'sponda') {
      const at = Math.round((y - SOURCE) / NODE)
      for (const node of data.river.slice(at - 2, at + 3)) node[1] = round2(node[1] + 0.35)
    }
    const near = data.obstacles.filter((o) => o.y > y - 3 && o.y < y + 5)
    const worst = near.sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y))[0]
    if (worst) data.obstacles = data.obstacles.filter((o) => o !== worst)
  }
  return data
}

export const sampleCanoeMoves = (data: CanoeData): CanoeMove[] => [
  ...[400, 180, 90, 30].map((metres) => paddle(data, metres)),
  { strokes: [] },
]
