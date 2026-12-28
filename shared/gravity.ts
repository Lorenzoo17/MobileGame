import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * La casa sottosopra: il personaggio corre da solo in un corridoio, e ogni tocco capovolge la gravità. Quello che era il
 * pavimento diventa il soffitto; si può toccare anche in volo, quante volte si vuole. Al primo urto è finita.
 * Il tempo va a scatti uguali (TICK_MS): con gli stessi tocchi la corsa viene identica sul telefono e sul server.
 *
 * Le misure sono in metri: x è la strada fatta, y l'altezza del centro del personaggio, fra 0 (sotto) e HIGH (sopra).
 * La strada fatta a ogni scatto non dipende da come si gioca: i portali cambiano la velocità, ma ci si passa sempre.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

/** Quanto è lunga la casa: molto più di quanto si riesca a fare. */
export const LENGTH = 1_500
/** Quanto è alto il corridoio. */
export const HIGH = 12
/** I primi metri sono liberi, per prendere la mano. */
export const CALM = 17

/** Le spine: da..a, su che lato (0 pavimento, 1 soffitto) e quanto sporgono. Le più alte sono colonne appuntite. */
export type Spikes = [from: number, to: number, side: 0 | 1, high: number]
/** Un tappeto volante: da..a, l'altezza di mezzo, di quanto va su e giù, in quanti scatti fa un giro, da dove parte (0–1). */
export type Carpet = [from: number, to: number, y: number, sway: number, period: number, phase: number]
/** Un portale: da qui in poi la velocità è moltiplicata. */
export type Portal = [x: number, factor: number]
export type GravityData = {
  spikes: Spikes[]
  carpets: Carpet[]
  portals: Portal[]
  /** Dove la gravità è leggera: da..a. */
  bubbles: [from: number, to: number][]
  coins: [x: number, y: number][]
}
/** I tocchi: quanti scatti dopo quello prima. */
export type GravityMove = { taps: number[] }

/** Il personaggio, per gli urti: un po' più piccolo del disegno, così si perdona una sfiorata. */
export const BODY = { w: 0.62, h: 0.94 }
const HALF = BODY.h / 2
export const CARPET_THICK = 0.5
/** Quanto si perdona sulle spine. */
const SLACK = 0.2
/** Quanto si perdona a chi prende il tappeto quasi di lato. */
const LEDGE = 0.75
/** Da quanto lontano si prende un gettone. */
const GRAB = { x: 0.75, y: 0.95 }
/** Quanti punti vale un gettone; un metro ne vale uno. */
export const COIN = 5

/** La gravità normale e quella leggera: quanto tira, la velocità massima e la spinta quando si tocca. */
const PULLS = {
  normal: { pull: 100, most: 27, kick: 5 },
  light: { pull: 30, most: 12, kick: 3 },
}
/** Toccando in volo quasi ci si ferma, poi si riparte dall'altra parte. */
const BRAKE = 0.3

export const MAX_TAPS = 2_200
export const GRAVITY_LIMIT_MS = 600_000

/** La precisione: punti → percentuale. Si ritocca qui. */
export const GRAVITY_ACCURACY: AccuracyCurve = [
  [0, 0],
  [60, 20],
  [250, 50],
  [500, 75],
  [1_200, 100],
]
export const gravityAccuracy = (score: number) => curveAccuracy(GRAVITY_ACCURACY, score)

/** Quanto è cresciuta la difficoltà a una certa distanza: da 0 alla partenza verso 1, senza arrivarci mai. */
const grown = (x: number, metres: number) => 1 - Math.exp(-Math.max(0, x) / metres)
/** La velocità, senza i portali: si ritocca qui. */
const PACE = { start: 6.4, gain: 5.6, metres: 340 }
const paceAt = (x: number) => PACE.start + PACE.gain * grown(x, PACE.metres)
export function factorAt({ portals }: GravityData, x: number) {
  let factor = 1
  for (const [at, f] of portals) if (at <= x) factor = f
  return factor
}
export const speedAt = (data: GravityData, x: number) => paceAt(x) * factorAt(data, x)

/** Un'onda morbida fra -1 e 1, fatta solo di conti esatti: viene uguale su ogni telefono. */
export function wave(turns: number) {
  const t = turns - Math.floor(turns)
  const u = t < 0.5 ? t * 4 - 1 : 3 - t * 4
  return (u * (3 - u * u)) / 2
}
export const carpetY = ([, , y, sway, period, phase]: Carpet, tick: number) => (sway ? y + sway * wave(tick / period + phase) : y)

// ---------------------------------------------------------------- La corsa

export type World = {
  tick: number
  x: number
  y: number
  vy: number
  /** Da che parte si cade: 1 verso il pavimento, -1 verso il soffitto. */
  down: 1 | -1
  /** Su cosa poggia: 'muro' (pavimento o soffitto), il numero del tappeto, o null in volo. */
  on: 'muro' | number | null
  coins: number
  taken: number[]
  over: Hit | null
}
export type Hit = 'spine' | 'tappeto' | 'arrivo'

export const begin = (): World => ({ tick: 0, x: 0, y: HALF, vy: 0, down: 1, on: 'muro', coins: 0, taken: [], over: null })
export const pointsOf = (w: World) => Math.floor(Math.max(0, w.x)) + w.coins * COIN

/** Le cose divise a fette di strada: a ogni scatto si guardano solo quelle vicine. */
const SLICE = 8
type Slice = { spikes: Spikes[]; carpets: number[]; coins: number[] }
const maps = new WeakMap<GravityData, Slice[]>()
function mapOf(data: GravityData) {
  let map = maps.get(data)
  if (map) return map
  map = Array.from({ length: Math.ceil(LENGTH / SLICE) + 4 }, () => ({ spikes: [], carpets: [], coins: [] }))
  const each = (from: number, to: number, add: (slice: Slice) => void) => {
    for (let i = Math.max(0, Math.floor((from - 1) / SLICE)); i <= Math.floor((to + 1) / SLICE); i++) if (map![i]) add(map![i]!)
  }
  data.spikes.forEach((it) => each(it[0], it[1], (s) => s.spikes.push(it)))
  data.carpets.forEach((it, i) => each(it[0], it[1], (s) => s.carpets.push(i)))
  data.coins.forEach(([x], i) => each(x, x, (s) => s.coins.push(i)))
  maps.set(data, map)
  return map
}
const sliceAt = (data: GravityData, x: number) => mapOf(data)[Math.max(0, Math.floor(x / SLICE))]!

/** Uno scatto: cambia w. tap: si tocca adesso. careful: chi prepara la casa si tiene più lontano dalle spine. */
export function step(data: GravityData, w: World, tap = false, careful = 0) {
  const light = data.bubbles.some(([a, b]) => w.x >= a && w.x < b)
  const { pull, most, kick } = light ? PULLS.light : PULLS.normal
  w.tick++
  if (tap) {
    w.down = w.down === 1 ? -1 : 1
    w.vy = (w.on === null ? w.vy * BRAKE : 0) - w.down * kick
    w.on = null
  }
  w.x += speedAt(data, w.x) * DT
  const near = sliceAt(data, w.x)
  const [left, right] = [w.x - BODY.w / 2, w.x + BODY.w / 2]
  if (typeof w.on === 'number') {
    const carpet = data.carpets[w.on]!
    if (left < carpet[1]) w.y = carpetY(carpet, w.tick) + w.down * (CARPET_THICK / 2 + HALF)
    else {
      w.on = null
      w.vy = 0
    }
  } else if (w.on === null) {
    const before = w.y
    w.vy = Math.max(-most, Math.min(most, w.vy - w.down * pull * DT))
    w.y += w.vy * DT
    for (const i of near.carpets) {
      const carpet = data.carpets[i]!
      if (right <= carpet[0] || left >= carpet[1]) continue
      const at = carpetY(carpet, w.tick)
      // La faccia su cui si cade è quella da cui si arriva.
      const face = at + w.down * (CARPET_THICK / 2 + HALF)
      const under = (face - w.y) * w.down
      if (under < 0) continue
      const was = (carpetY(carpet, w.tick - 1) + w.down * (CARPET_THICK / 2 + HALF) - before) * w.down
      if (was <= LEDGE && w.vy * w.down <= 0) {
        w.y = face
        w.vy = 0
        w.on = i
      } else if (under < CARPET_THICK + BODY.h) w.over = 'tappeto'
    }
    if (w.on === null && (w.down === 1 ? w.y <= HALF : w.y >= HIGH - HALF)) {
      w.y = w.down === 1 ? HALF : HIGH - HALF
      w.vy = 0
      w.on = 'muro'
    }
    // Fuori dal corridoio non si va mai, nemmeno appena toccato.
    w.y = Math.max(HALF, Math.min(HIGH - HALF, w.y))
  }
  for (const i of near.coins) {
    const [x, y] = data.coins[i]!
    if (Math.abs(x - w.x) < GRAB.x && Math.abs(y - w.y) < GRAB.y && !w.taken.includes(i)) {
      w.taken.push(i)
      w.coins++
    }
  }
  const less = SLACK - careful
  for (const [a, b, side, high] of near.spikes) {
    if (right <= a + less || left >= b - less) continue
    if (side === 0 ? w.y - HALF < high - less : w.y + HALF > HIGH - high + less) w.over = 'spine'
  }
  if (!w.over && w.x >= LENGTH) w.over = 'arrivo'
}

/** La corsa intera, fino all'urto; each vede il mondo dopo ogni scatto. null se i tocchi non tornano. */
export function race(data: GravityData, { taps }: GravityMove, each?: (w: World) => void) {
  if (taps.some((gap, i) => i > 0 && gap < 1)) return null
  const w = begin()
  let next = 0
  let at = taps[0] ?? Infinity
  while (!w.over) {
    const tap = w.tick === at
    if (tap) at += taps[++next] ?? Infinity
    step(data, w, tap)
    each?.(w)
  }
  return next < taps.length ? null : w
}
export function countGravity(data: GravityData, move: GravityMove) {
  const end = race(data, move)
  return end && { score: pointsOf(end), tiebreak: Math.floor((end.x % 1) * 100) }
}
export const gravityMoveSchema = z.strictObject({
  taps: z.array(z.number().int().min(0).max(60_000)).max(MAX_TAPS),
})
/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export function acceptableGravity(data: GravityData, move: GravityMove, elapsedMs: number) {
  const end = race(data, move)
  return !!end && end.tick * TICK_MS <= elapsedMs + 300
}

// ---------------------------------------------------------------- Chi sa già la strada

/** Ogni quanti scatti chi prova la strada decide se toccare. */
const THINK = 5
const copy = (w: World): World => ({ ...w, taken: [] })

/**
 * I tocchi che portano da un punto fino a until; null se non c'è modo. Tiene un po' più di distanza dalle spine
 * (careful), così la strada che esiste la può fare anche una persona.
 */
export function plan(data: GravityData, from: World, until: number, careful = 0.12, budget = 60_000): { taps: number[]; far: number } {
  type Frame = { w: World; option: number; tap: number | null }
  const seen = new Set<number>()
  const stack: Frame[] = [{ w: copy(from), option: 0, tap: null }]
  let far = from.x
  while (stack.length && budget-- > 0) {
    const top = stack.at(-1)!
    if (top.w.x >= until) return { taps: stack.flatMap((f) => (f.tap === null ? [] : [f.tap])), far: until }
    if (top.option > 1) {
      stack.pop()
      continue
    }
    // Prima si prova a non toccare; stando vicini alle spine, prima a toccare.
    const tap = top.option++ === 1
    const w = copy(top.w)
    for (let i = 0; i < THINK && !w.over; i++) step(data, w, tap && i === 0, careful)
    if (w.over && w.over !== 'arrivo') continue
    far = Math.max(far, w.x)
    const on = w.on === null ? 0 : w.on === 'muro' ? 1 : 2
    const key = (((w.tick * 40 + Math.round(w.y * 3)) * 32 + Math.round(w.vy / 4) + 12) * 3 + on) * 2 + (w.down === 1 ? 1 : 0)
    if (seen.has(key)) continue
    seen.add(key)
    stack.push({ w, option: 0, tap: tap ? top.w.tick : null })
  }
  return { taps: [], far }
}
const gapsOf = (ticks: number[]) => ticks.map((t, i) => t - (ticks[i - 1] ?? 0))
/** Una corsa giocata bene fino a metres; poi non si tocca più. */
export const playGravity = (data: GravityData, metres = 400): GravityMove => ({ taps: gapsOf(plan(data, begin(), metres).taps) })

// ---------------------------------------------------------------- La casa del giorno

type Random = () => number
const round2 = (n: number) => Math.round(n * 100) / 100 + 0
const between = (random: Random, a: number, b: number) => a + (b - a) * random()
/** side: il lato dove si sta correndo, cioè quello da rendere scomodo. */
type Build = { x: number; v: number; d: number; side: 0 | 1; random: Random; light: boolean; out: GravityData }
type Pattern = { from: number; light?: boolean; build: (b: Build) => { x: number; side: 0 | 1 } }
const other = (side: 0 | 1): 0 | 1 => (side ? 0 : 1)
/** L'altezza a tanti metri dal lato scelto. */
const off = (side: 0 | 1, metres: number) => round2(side ? HIGH - metres : metres)
const LOW = 0.95

const PATTERNS: Pattern[] = [
  {
    // Spine dove si corre, poi dall'altra parte, e così via.
    from: 0,
    light: true,
    build: ({ x, v, d, side, random, light, out }) => {
      const times = 1 + Math.floor(random() * (1.7 + 2.2 * d))
      let at = x
      let here = side
      for (let i = 0; i < times; i++) {
        const long = between(random, 1.4, 2.6 + 2.2 * d)
        out.spikes.push([at, at + long, here, LOW])
        if (random() < 0.55) for (let n = 0; n < 3; n++) out.coins.push([at + long / 2 + (n - 1) * 1.1, off(other(here), 0.7)])
        at += long + v * (light ? 1.05 : between(random, 0.85 - 0.25 * d, 1.05 - 0.32 * d))
        here = other(here)
      }
      return { x: at - v * 0.35, side: here }
    },
  },
  {
    // Una fila lunga con i gettoni a mezz'aria sopra le punte: per prenderli si tocca due volte in volo.
    from: 0.05,
    build: ({ x, v, side, random, out }) => {
      const long = v * between(random, 0.8, 1.1)
      out.spikes.push([x, x + long, side, LOW])
      const high = between(random, 3.6, 5.6)
      for (let n = 0; n < 4; n++) out.coins.push([x + long * 0.3 + n * 1.1, off(side, high + [0, 0.7, 0.7, 0][n]!)])
      return { x: x + long, side: other(side) }
    },
  },
  {
    // Una colonna alta dal lato dove si corre: si passa solo dall'altra parte.
    from: 0.1,
    light: true,
    build: ({ x, d, side, random, out }) => {
      const high = between(random, 5.5, 7 + 1.4 * d)
      out.spikes.push([x, x + 1.2, side, high])
      for (let n = 0; n < 3; n++) out.coins.push([x + 0.6 + (n - 1) * 1.1, off(other(side), (HIGH - high) / 2 - Math.abs(n - 1) * 0.5)])
      return { x: x + 1.2, side: other(side) }
    },
  },
  {
    // Due colonne con un varco a mezz'aria: si resta sospesi toccando più volte.
    from: 0.3,
    build: ({ x, v, d, side, random, out }) => {
      const gap = 5.6 - 1.3 * d
      const doors = 1 + Math.floor(random() * (0.6 + 1.6 * d))
      let at = x
      let low = between(random, 2.4, HIGH - gap - 2.4)
      for (let i = 0; i < doors; i++) {
        out.spikes.push([at, at + 1.1, 0, round2(low)], [at, at + 1.1, 1, round2(HIGH - gap - low)])
        out.coins.push([at + 0.55, low + gap / 2])
        at += v * between(random, 0.85, 1.05)
        low = Math.max(2, Math.min(HIGH - gap - 2, low + between(random, -2, 2)))
      }
      return { x: at - v * 0.5, side }
    },
  },
  {
    // Spine sopra e sotto: ci si appoggia ai tappeti, dall'una o dall'altra faccia.
    from: 0.22,
    build: ({ x, v, d, side, random, out }) => {
      const count = 2 + Math.floor(random() * (1 + 2 * d))
      const start = x
      let at = x - v * 0.1
      for (let i = 0; i < count; i++) {
        const long = v * between(random, 0.75 - 0.15 * d, 1.05 - 0.2 * d)
        const y = between(random, 4.4, HIGH - 4.4)
        const sway = random() < 0.35 + 0.5 * d ? between(random, 0.8, 1.7) : 0
        out.carpets.push([at, at + long, y, sway, Math.round(between(random, 100, 160)), random()])
        const face = random() < 0.5 ? 1 : -1
        if (random() < 0.7) for (let n = 0; n < 2; n++) out.coins.push([at + long / 2 + (n - 0.5) * 1.1, y + face * (1.2 + sway)])
        at += long + v * between(random, 0.16, 0.24 + 0.08 * d)
      }
      out.spikes.push([start, at - v * 0.1, 0, LOW], [start, at - v * 0.1, 1, LOW])
      return { x: at, side }
    },
  },
  {
    // Colonne sfalsate: su, giù, su.
    from: 0.4,
    build: ({ x, v, d, side, random, out }) => {
      let at = x
      let here = side
      const times = 2 + Math.floor(random() * (1 + 1.6 * d))
      for (let i = 0; i < times; i++) {
        const high = between(random, 5.2, 6.4)
        out.spikes.push([at, at + 1.1, here, round2(high)])
        if (i) out.coins.push([at - v * 0.35, HIGH / 2])
        at += v * between(random, 0.72, 0.9 - 0.08 * d)
        here = other(here)
      }
      return { x: at - v * 0.3, side: here }
    },
  },
]

/** Ogni quanti metri c'è una stanza speciale, e quanto è lunga. */
const ROOMS = { first: 75, every: [70, 110], long: [34, 48] } as const
/** Fin qui si trovano solo le cose più semplici, una alla volta. */
const EASY = 45
const FAST = 1.35
const SLOW = 0.75

function makeHouse(random: Random): GravityData {
  const out: GravityData = { spikes: [], carpets: [], portals: [], bubbles: [], coins: [] }
  let x = CALM
  let side: 0 | 1 = 0
  let nextRoom: number = ROOMS.first
  let room: { kind: 'veloce' | 'lento' | 'bolle'; until: number } | null = null
  let last = -1
  let turn = Math.floor(random() * 3)
  while (x < LENGTH) {
    if (room && x > room.until) {
      if (room.kind === 'bolle') out.bubbles.at(-1)![1] = round2(x - 1)
      else out.portals.push([round2(x - 1), 1])
      nextRoom = x + between(random, ...ROOMS.every)
      room = null
    } else if (!room && x > nextRoom) {
      // Le stanze speciali girano a turno, così si vedono tutte.
      const kind = (['bolle', 'veloce', 'lento'] as const)[turn++ % 3]!
      room = { kind, until: x + between(random, ...ROOMS.long) }
      if (kind === 'bolle') out.bubbles.push([round2(x - 1), round2(room.until)])
      else out.portals.push([round2(x - 1), kind === 'veloce' ? FAST : SLOW])
      x += paceAt(x) * 0.6
    }
    const d = grown(x - EASY, 300)
    const v = paceAt(x) * (room?.kind === 'veloce' ? FAST : room?.kind === 'lento' ? SLOW : 1)
    const light = room?.kind === 'bolle'
    const ready = PATTERNS.map((p, i) => ({ p, i })).filter(({ p, i }) => p.from <= d && i !== last && (!light || p.light))
    const list = ready.length ? ready : [{ p: PATTERNS[0]!, i: 0 }]
    const { p, i } = list[Math.floor(random() * list.length)]!
    last = i
    const end = p.build({ x: round2(x), v, d, side, random, light, out })
    side = end.side
    // Più si va avanti, meno si respira.
    x = end.x + v * between(random, 0.75, 1.15) * (1.35 - 0.65 * d) * (light ? 1.4 : 1)
  }
  if (room?.kind === 'bolle') out.bubbles.at(-1)![1] = LENGTH + 20
  return tidy(out)
}
/** Numeri corti, e niente gettoni dentro alle spine o ai tappeti. */
function tidy(data: GravityData): GravityData {
  const spikes = data.spikes.map(([a, b, side, high]): Spikes => [round2(a), round2(b), side, high]).sort((a, b) => a[0] - b[0])
  const carpets = data.carpets.map(([a, b, y, s, p, f]): Carpet => [round2(a), round2(b), round2(y), round2(s), p, round2(f)])
  const free = ([x, y]: [number, number]) =>
    !spikes.some(([a, b, side, high]) => x > a - 0.5 && x < b + 0.5 && (side ? y > HIGH - high - 0.45 : y < high + 0.45)) &&
    !carpets.some(([a, b, cy, sway]) => x > a - 0.4 && x < b + 0.4 && Math.abs(y - cy) < sway + 0.65)
  const coins = data.coins.map(([x, y]): [number, number] => [round2(x), round2(y)]).filter(free)
  return { ...data, spikes, carpets, coins }
}

/**
 * La casa del giorno. Chi sa già la strada la prova tutta: dove resta bloccato si tolgono le spine che lo bloccano.
 * Così si può sempre andare avanti.
 */
export function generateGravityData(random: Random = Math.random): GravityData {
  let data = makeHouse(random)
  for (let tries = 0; tries < 120; tries++) {
    const { taps, far } = plan(data, begin(), LENGTH, 0.12, 400_000)
    if (taps.length) break
    const near = (a: number, b: number) => a < far + 5 && b > far - 5
    const worst = data.spikes.filter(([a, b]) => near(a, b)).sort((a, b) => b[3] - a[3])[0]
    if (!worst) break
    data = { ...data, spikes: data.spikes.filter((it) => it !== worst) }
  }
  return data
}

export const sampleGravityMoves = (data: GravityData): GravityMove[] => [
  ...[320, 150, 60].map((metres) => playGravity(data, metres)),
  { taps: [] },
]
