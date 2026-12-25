import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Il ladro di caramelle: di notte, fra le bancarelle della fiera, si tocca dove andare e ci si va da soli. I guardiani
 * fanno sempre lo stesso giro e vedono solo dentro la luce della loro torcia; casse e bancarelle la fermano. Con almeno
 * una caramella nel sacco si può scappare dall'uscita, o rischiare per prenderne altre. Se ti prendono, o finisce il
 * tempo, finisce la partita e il sacco di quel livello è perso.
 *
 * Tutto va avanti a scatti di 50 ms, sempre nello stesso modo: il server rifà la partita dai soli tocchi.
 */

export const TICK_MS = 50
const seconds = (s: number) => Math.round((s * 1000) / TICK_MS)

// ---------------------------------------------------------------- La mappa

/**
 * Le caselle sono rombi, come si vedono di sbieco: `u` va da sinistra a destra, `v` dal basso all'alto. Per i conti si
 * usano `x` e `y`, che corrono lungo i lati delle casse.
 */
export type Spot = { u: number; v: number; x: number; y: number }
export const HALF = 4
export const ROWS = 16
export const SPOTS: Spot[] = Array.from({ length: ROWS }, (_, v) =>
  Array.from({ length: 2 * HALF + 1 }, (_, i) => i - HALF)
    .filter((u) => (u + v) % 2 === 0)
    .map((u) => ({ u, v, x: (v + u) / 2, y: (v - u) / 2 })),
).flat()
const INDEX = new Map(SPOTS.map(({ x, y }, i) => [`${x},${y}`, i]))
export const spotAt = (x: number, y: number) => INDEX.get(`${x},${y}`) ?? -1

/** Gli otto passi, in senso antiorario: ognuno è un ottavo di giro. */
const STEPS = [
  [1, 0],
  [1, 1],
  [0, 1],
  [-1, 1],
  [-1, 0],
  [-1, -1],
  [0, -1],
  [1, -1],
] as const
/** Quanti scatti ci vogliono per un passo dritto e per uno in diagonale. */
const WALK = 6
const SLANT = 8
type Door = { to: number; ticks: number; slant: boolean; turn: number; sides: number[] }
/** Da ogni casella, dove si può andare; in diagonale non si tagliano gli spigoli (`sides`). */
const DOORS: Door[][] = SPOTS.map(({ x, y }) =>
  STEPS.flatMap(([dx, dy], turn) => {
    const to = spotAt(x + dx, y + dy)
    const slant = dx !== 0 && dy !== 0
    const sides = slant ? [spotAt(x + dx, y), spotAt(x, y + dy)].filter((one) => one >= 0) : []
    return to < 0 ? [] : [{ to, ticks: slant ? SLANT : WALK, slant, turn, sides }]
  }),
)

/** Un giro intero è di 64 spicchi. Seni e coseni arrotondati: uguali su ogni telefono. */
export const TURNS = 64
const round4 = (n: number) => Math.round(n * 1e4) / 1e4
export const AIM = Array.from({ length: TURNS }, (_, i) => {
  const a = (i * 2 * Math.PI) / TURNS
  return [round4(Math.cos(a)), round4(Math.sin(a))] as const
})

/** 0 = cassa, 1 = bancarella (sempre a coppie, una accanto all'altra). */
export type Wall = [spot: number, kind: 0 | 1]
export type Candy = { spot: number; coins: number }
/** Un guardiano di ronda va avanti e indietro lungo `path`; una vedetta sta ferma e guarda a turno verso `looks`. */
export type Guard = { path: number[]; pace: number; phase: number; looks?: number[] }
export type ThiefLevel = {
  start: number
  exit: number
  walls: Wall[]
  candies: Candy[]
  guards: Guard[]
  /** Fin dove arriva la torcia, in caselle, e quanto è larga (il coseno di mezzo cono). */
  range: number
  wide: number
  limit: number
}
export type ThiefData = { levels: ThiefLevel[] }
/** Un tocco: quanti scatti dopo quello prima, e in quale casella andare. */
export type Tap = [wait: number, spot: number]
export type ThiefMove = { taps: Tap[] }

export const LEVELS = 20
export const START = seconds(1)
/** La pausa fra un livello e l'altro. */
export const REST = seconds(1.6)
/** Quanto ci mette un guardiano ad accorgersi: di più se si è appena affacciati, e poi se ne dimentica piano. */
export const ALARM = 16
const NOTICE = 2
/** Più vicino di così il guardiano ti acchiappa e basta. */
const GRAB = 0.6
const WALL = 0.46
const LEVEL_COINS = 20
const TIME_COINS = 30

const wallsOf = new WeakMap<ThiefLevel, Uint8Array>()
/** Quali caselle sono occupate da casse e bancarelle. */
export function blockedOf(level: ThiefLevel) {
  let map = wallsOf.get(level)
  if (!map) wallsOf.set(level, (map = blocking(level.walls)))
  return map
}
function blocking(walls: Wall[]) {
  const map = new Uint8Array(SPOTS.length)
  for (const [spot] of walls) map[spot] = 1
  return map
}
const open = (blocked: Uint8Array, { to, sides }: Door) => !blocked[to] && sides.every((one) => !blocked[one])

/** Da dove si arriva a ogni casella, per la strada più corta da `from`; −1 = non ci si arriva. */
function explore(blocked: Uint8Array, from: number) {
  const far = new Int32Array(SPOTS.length).fill(1e6)
  const back = new Int32Array(SPOTS.length).fill(-1)
  const todo = [from]
  far[from] = 0
  back[from] = from
  while (todo.length) {
    let best = 0
    for (let i = 1; i < todo.length; i++) if (far[todo[i]!]! < far[todo[best]!]!) best = i
    const now = todo.splice(best, 1)[0]!
    for (const door of DOORS[now]!) {
      const long = far[now]! + door.ticks
      if (long >= far[door.to]! || !open(blocked, door)) continue
      if (back[door.to]! < 0) todo.push(door.to)
      far[door.to] = long
      back[door.to] = now
    }
  }
  return back
}
function pathTo(back: Int32Array, from: number, to: number) {
  if (back[to]! < 0) return null
  const path: number[] = []
  for (let one = to; one !== from; one = back[one]!) path.unshift(one)
  return path
}
/** La strada più corta, senza la casella di partenza; null = non ci si arriva. */
export const findPath = (blocked: Uint8Array, from: number, to: number) => pathTo(explore(blocked, from), from, to)

// ---------------------------------------------------------------- I guardiani

export type Pose = { x: number; y: number; turn: number }
const TURN_PACE = 2
const LOOK_BACK = 10
const LOOK_ROUND = 26
const films = new WeakMap<Guard, Pose[]>()
/** Il giro intero di un guardiano, scatto per scatto: poi ricomincia. */
export function filmOf(guard: Guard): Pose[] {
  const known = films.get(guard)
  if (known) return known
  const film: Pose[] = []
  const place = (spot: number) => ({ x: SPOTS[spot]!.x, y: SPOTS[spot]!.y })
  const wait = (ticks: number, spot: number, turn: number) => {
    for (let i = 0; i < ticks; i++) film.push({ ...place(spot), turn })
  }
  const spin = (spot: number, from: number, to: number) => {
    const way = (((to - from + TURNS * 1.5) % TURNS) + TURNS) % TURNS - TURNS / 2 // prettier-ignore
    const ticks = Math.ceil(Math.abs(way) / TURN_PACE)
    for (let i = 1; i <= ticks; i++) film.push({ ...place(spot), turn: (((from + Math.sign(way) * Math.min(i * TURN_PACE, Math.abs(way))) % TURNS) + TURNS) % TURNS }) // prettier-ignore
  }
  const { path, pace, looks } = guard
  if (looks) {
    looks.forEach((look, i) => {
      wait(LOOK_ROUND, path[0]!, look)
      spin(path[0]!, look, looks[(i + 1) % looks.length]!)
    })
  } else {
    const round = [...path, ...path.slice(0, -1).reverse()]
    const legs = round.slice(1).map((to, i) => {
      const from = round[i]!
      const door = DOORS[from]!.find((one) => one.to === to)!
      return { from, to, turn: door.turn * 8, ticks: door.slant ? Math.round(pace * 1.4) : pace }
    })
    legs.forEach(({ from, to, turn, ticks }, i) => {
      const [a, b] = [place(from), place(to)]
      for (let k = 1; k <= ticks; k++) film.push({ x: a.x + ((b.x - a.x) * k) / ticks, y: a.y + ((b.y - a.y) * k) / ticks, turn })
      if (to === path.at(-1) || to === path[0]) wait(LOOK_BACK, to, turn)
      spin(to, turn, legs[(i + 1) % legs.length]!.turn)
    })
  }
  films.set(guard, film)
  return film
}
/** Dov'è un guardiano e dove guarda, dopo questi scatti dall'inizio del livello. */
export function guardAt(guard: Guard, ticks: number) {
  const film = filmOf(guard)
  return film[(Math.max(0, ticks) + guard.phase) % film.length]!
}

/** Quanto lontano arriva un raggio prima di sbattere su una cassa: da 0 a 1 del pezzo (dx, dy). */
export function reach(level: ThiefLevel, x: number, y: number, dx: number, dy: number) {
  // Si chiama centinaia di volte a fotogramma: qui niente liste, solo numeri.
  let free = 1
  for (let i = 0; i < level.walls.length; i++) {
    const box = SPOTS[level.walls[i]![0]]!
    let near = 0
    let far = free
    for (let side = 0; side < 2; side++) {
      const from = side ? y : x
      const along = side ? dy : dx
      const middle = side ? box.y : box.x
      if (Math.abs(along) < 1e-9) {
        if (Math.abs(from - middle) >= WALL) far = -1
        continue
      }
      const a = (middle - WALL - from) / along
      const b = (middle + WALL - from) / along
      near = Math.max(near, Math.min(a, b))
      far = Math.min(far, Math.max(a, b))
    }
    if (near < far) free = near
  }
  return free
}

/** Il guardiano vede questo punto: è nella luce, e in mezzo non c'è niente. */
export function sees(level: ThiefLevel, { x, y, turn }: Pose, px: number, py: number, more = 0) {
  const [dx, dy] = [px - x, py - y]
  const far = dx * dx + dy * dy
  if (far > (level.range + more) ** 2) return false
  const [ax, ay] = AIM[turn]!
  const ahead = dx * ax + dy * ay
  return ahead > 0 && ahead * ahead >= level.wide * level.wide * far && reach(level, x, y, dx, dy) >= 1
}

// ---------------------------------------------------------------- La partita

/** Il ladro: fra quali caselle è, e quanti scatti ha già fatto dei `long` che servono. */
export type Me = { from: number; to: number; done: number; long: number }
export type Safe = { level: number; bag: number[]; ticks: number; coins: number }
export type Over = { why: 'preso'; guard: number } | { why: 'tempo' } | { why: 'finito' }
export type World = {
  tick: number
  level: number
  /** Da quale scatto si gioca questo livello. */
  since: number
  me: Me
  path: number[]
  /** Le caramelle nel sacco, nell'ordine in cui si sono prese. */
  bag: number[]
  /** Quanto si è insospettito ogni guardiano: ad ALARM ti prende. */
  alarm: number[]
  saved: Safe[]
  coins: number
  over: Over | null
}

const still = (spot: number): Me => ({ from: spot, to: spot, done: 0, long: 0 })
const enter = (data: ThiefData, level: number, since: number) => {
  const { start, guards } = data.levels[level]!
  return { level, since, me: still(start), path: [], bag: [], alarm: guards.map(() => 0) }
}
export const opening = (data: ThiefData): World => ({ tick: 0, ...enter(data, 0, START), saved: [], coins: 0, over: null })

export function placeOf({ from, to, done, long }: Me, part = 0) {
  const [a, b] = [SPOTS[from]!, SPOTS[to]!]
  const k = long ? Math.min(1, (done + part) / long) : 0
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }
}
const doorTo = (from: number, to: number) => DOORS[from]!.find((one) => one.to === to)!
export const bagCoins = (level: ThiefLevel, bag: number[]) => bag.reduce((sum, i) => sum + level.candies[i]!.coins, 0)

/** Quanto vale un livello portato in salvo: le caramelle, un premio fisso e un pochino per il tempo rimasto. */
export const coinsOf = (level: ThiefLevel, bag: number[], ticks: number) =>
  bagCoins(level, bag) + LEVEL_COINS + Math.round(TIME_COINS * Math.max(0, 1 - ticks / level.limit))

/** Uno scatto avanti: si muove il ladro, poi si vede se qualcuno se ne accorge. */
export function step(data: ThiefData, world: World): World {
  if (world.over) return world
  const tick = world.tick + 1
  if (tick <= world.since) return { ...world, tick }
  const level = data.levels[world.level]!
  let { me, path, bag } = world
  if (me.long) {
    me = { ...me, done: me.done + 1 }
    if (me.done >= me.long) {
      const here = me.to
      const candy = level.candies.findIndex((one, i) => one.spot === here && !bag.includes(i))
      if (candy >= 0) bag = [...bag, candy]
      const [next, ...rest] = path
      me = next === undefined ? still(here) : { from: here, to: next, done: 0, long: doorTo(here, next).ticks }
      path = rest
    }
  }
  const now = { ...world, tick, me, path, bag }
  const ticks = tick - world.since
  if (!me.long && me.from === level.exit && bag.length) {
    const coins = coinsOf(level, bag, ticks)
    const done = { ...now, coins: world.coins + coins, saved: [...world.saved, { level: world.level, bag, ticks, coins }] }
    if (world.level + 1 >= data.levels.length) return { ...done, over: { why: 'finito' } }
    return { ...done, ...enter(data, world.level + 1, tick + REST) }
  }
  const { x, y } = placeOf(me)
  const alarm = level.guards.map((guard, i) => {
    const pose = guardAt(guard, ticks)
    if ((pose.x - x) ** 2 + (pose.y - y) ** 2 < GRAB * GRAB) return ALARM
    return Math.max(0, Math.min(ALARM, world.alarm[i]! + (sees(level, pose, x, y) ? NOTICE : -1)))
  })
  const caught = alarm.findIndex((one) => one >= ALARM)
  const over: Over | null = caught >= 0 ? { why: 'preso', guard: caught } : ticks >= level.limit ? { why: 'tempo' } : null
  return { ...now, alarm, over }
}

/** Si tocca una casella: il ladro ci va per la strada più corta. null = non si può. */
export function tap(data: ThiefData, world: World, spot: number): World | null {
  if (world.over || world.tick < world.since) return null
  const { me } = world
  const path = findPath(blockedOf(data.levels[world.level]!), me.to, spot)
  if (!path) return null
  const [first, ...rest] = path
  if (first === undefined) return { ...world, path }
  if (!me.long) return { ...world, me: { from: me.from, to: first, done: 0, long: doorTo(me.from, first).ticks }, path: rest }
  // A metà di un passo si può tornare subito indietro; altrimenti prima si finisce il passo.
  if (first === me.from) return { ...world, me: { from: me.to, to: me.from, done: me.long - me.done, long: me.long }, path: rest }
  return { ...world, path }
}

/** Più di così una partita non può durare. */
export const THIEF_LIMIT_MS = 15 * 60_000
const MAX_TICKS = THIEF_LIMIT_MS / TICK_MS

/** Rifà tutta la partita; dopo l'ultimo tocco va avanti da sola finché non finisce. null = tocchi che non tornano. */
export function replay(data: ThiefData, { taps }: ThiefMove, watch?: (world: World) => void): World | null {
  let world = opening(data)
  for (const [wait, spot] of taps) {
    for (let i = 0; i < wait && !world.over; i++) {
      world = step(data, world)
      watch?.(world)
    }
    const next = tap(data, world, spot)
    if (!next) return null
    world = next
  }
  while (!world.over && world.tick < MAX_TICKS) {
    world = step(data, world)
    watch?.(world)
  }
  return world
}

export function countCandies(data: ThiefData, move: ThiefMove) {
  const end = replay(data, move)
  // A parità di gettoni vince chi ci ha messo meno.
  return end && { score: end.coins, tiebreak: end.saved.length ? MAX_TICKS - end.saved.reduce((sum, one) => sum + one.ticks, 0) : 0 }
}
/** I tocchi tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export const acceptableThief = (data: ThiefData, move: ThiefMove, elapsedMs: number) =>
  move.taps.reduce((sum, [wait]) => sum + wait, 0) * TICK_MS <= elapsedMs + 1_500 && replay(data, move) !== null

export const thiefMoveSchema = z.strictObject({
  taps: z
    .array(
      z.tuple([
        z.number().int().min(0).max(MAX_TICKS),
        z
          .number()
          .int()
          .min(0)
          .max(SPOTS.length - 1),
      ]),
    )
    .max(4_000),
})

export const THIEF_ACCURACY: AccuracyCurve = [
  [0, 0],
  [100, 25],
  [450, 52],
  [1_000, 80],
  [2_000, 100],
]
export const thiefAccuracy = (coins: number) => curveAccuracy(THIEF_ACCURACY, coins)

// ---------------------------------------------------------------- Chi sa già tutto: la strada sicura

/** I conti si fanno ogni due scatti: bastano, e si fa molto prima. */
const BEAT = 2
/** Quali caselle sono sotto gli occhi di qualcuno, battuta per battuta; con un po' di margine. */
export function watchOf(level: ThiefLevel) {
  const beats = Math.floor(level.limit / BEAT)
  const seen = new Uint8Array((beats + 1) * SPOTS.length)
  for (const guard of level.guards) {
    // Il giro si ripete: ogni posa si guarda una volta sola.
    const looks = new Map<Pose, number[]>()
    // Contano solo le casse che la sua torcia può toccare.
    const close = (wall: number) => guard.path.some((spot) => (SPOTS[spot]!.x - SPOTS[wall]!.x) ** 2 + (SPOTS[spot]!.y - SPOTS[wall]!.y) ** 2 < (level.range + 1) ** 2) // prettier-ignore
    const around = { ...level, walls: level.walls.filter(([wall]) => close(wall)) }
    for (let beat = 0; beat <= beats; beat++) {
      const pose = guardAt(guard, beat * BEAT)
      let spots = looks.get(pose)
      if (!spots) {
        spots = SPOTS.flatMap(({ x, y }, i) => ((x - pose.x) ** 2 + (y - pose.y) ** 2 < 1 || sees(around, pose, x, y, 0.15) ? [i] : []))
        looks.set(pose, spots)
      }
      for (const spot of spots) seen[beat * SPOTS.length + spot] = 1
    }
  }
  return { beats, seen }
}
type Watch = ReturnType<typeof watchOf>
/** Un passo della strada: da quale battuta, e verso dove. */
type Leg = [beat: number, to: number]

/** Il modo più svelto di arrivare a una di queste caselle senza farsi mai vedere, partendo da qui a questa battuta. */
export function sneak(level: ThiefLevel, { beats, seen }: Watch, from: number, start: number, goals: number[]) {
  const size = SPOTS.length
  const blocked = blockedOf(level)
  const back = new Int32Array((beats + 1) * size).fill(-1)
  const safe = (beat: number, spot: number) => beat <= beats && !seen[beat * size + spot]
  back[start * size + from] = start * size + from
  for (let beat = start; beat <= beats; beat++)
    for (let spot = 0; spot < size; spot++) {
      const key = beat * size + spot
      if (back[key]! < 0) continue
      if (goals.includes(spot)) {
        const legs: Leg[] = []
        for (let at = key; back[at] !== at; at = back[at]!) {
          const old = back[at]!
          if (old % size !== at % size) legs.unshift([Math.floor(old / size), at % size])
        }
        return { spot, beat, legs }
      }
      if (safe(beat + 1, spot) && back[key + size]! < 0) back[key + size] = key
      if (!safe(beat + 1, spot)) continue
      for (const door of DOORS[spot]!) {
        // Sull'uscita ci si va solo per uscire: fermarsi lì con il sacco pieno chiude il livello.
        if (door.to === level.exit && !goals.includes(door.to)) continue
        const long = door.ticks / BEAT
        const end = (beat + long) * size + door.to
        if (!safe(beat + 2, door.to) || !safe(beat + 3, door.to) || !safe(beat + long, door.to)) continue
        if (back[end]! < 0 && open(blocked, door)) back[end] = key
      }
    }
  return null
}

/** La strada che prende tutte le caramelle e arriva all'uscita senza farsi mai vedere; null = non c'è, o è troppo lunga. */
export function cleanSweep(level: ThiefLevel, watch = watchOf(level)): Leg[] | null {
  const legs: Leg[] = []
  let [spot, beat] = [level.start, 0]
  let left = level.candies.map((one) => one.spot)
  while (true) {
    const next = sneak(level, watch, spot, beat, left.length ? left : [level.exit])
    if (!next) return null
    legs.push(...next.legs)
    ;[spot, beat] = [next.spot, next.beat]
    if (!left.length) return legs
    left = left.filter((one) => one !== spot)
  }
}

// ---------------------------------------------------------------- Come nasce un livello

type Random = () => number

/** Quanto è difficile un livello: sale piano, un po' alla volta. */
export function planOf(n: number) {
  return {
    guards: n < 2 ? 1 : n < 6 ? 2 : n < 12 ? 3 : 4,
    candies: n < 3 ? 3 : n < 9 ? 4 : 5,
    /** Quanti scatti ci mette un guardiano a fare un passo. */
    pace: Math.max(10, Math.round(16 - 0.35 * n)),
    range: Math.min(3.6, round4(2.6 + 0.06 * n)),
    /** Mezzo cono, in gradi. */
    half: Math.min(34, 28 + 0.4 * n),
    limit: seconds(45 * 0.98 ** n),
  }
}
export const PRIZES = [10, 20, 30, 40, 50]
const STALLS = 4
const CRATES = 7

export function generateLevel(n: number, random: Random = Math.random): ThiefLevel {
  const plan = planOf(n)
  const wide = round4(Math.cos((plan.half * Math.PI) / 180))
  let spare: ThiefLevel | null = null
  for (let look = 0; look < 400; look++) {
    const made = sketch(n, wide, random)
    if (!made) continue
    const { level, watch } = made
    const legs = cleanSweep(level, watch)
    if (!legs || !proven(level, legs)) continue
    // Correndo senza guardare ci si deve far prendere: se no non è un gioco di nascondino.
    if (legs.at(-1)![0] * BEAT <= level.limit * 0.62 && (n < 1 || !dash(level))) return level
    spare ??= level
  }
  // Con tanti guardiani capita di non riuscirci: allora una fiera appena più facile.
  if (n > 4) return { ...generateLevel(n - 5, random), limit: plan.limit }
  return spare ?? { ...plainLevel, limit: plan.limit }
}

/** Una mappa a caso; null = è venuta male. */
function sketch(n: number, wide: number, random: Random): { level: ThiefLevel; watch: Watch } | null {
  const plan = planOf(n)
  const pickOne = <T>(list: T[]) => list[Math.floor(random() * list.length)]!
  const row = (v: number, edge: number) => SPOTS.flatMap((one, i) => (one.v === v && Math.abs(one.u) <= edge ? [i] : []))
  const [start, exit] = [pickOne(row(0, 2)), pickOne(row(ROWS - 1, 3))]
  const doorstep = [start, exit].flatMap((one) => [one, ...DOORS[one]!.map((door) => door.to)])

  // Prima le bancarelle, lunghe due caselle, poi le casse.
  const walls: Wall[] = []
  const taken = new Set(doorstep)
  const free = () => SPOTS.map((_, i) => i).filter((one) => !taken.has(one))
  for (let i = 0; i < STALLS + CRATES; i++) {
    const spot = pickOne(free())
    const pair = i < STALLS ? pickOne(DOORS[spot]!.filter((door) => !door.slant && !taken.has(door.to)).map((door) => door.to)) : spot
    if (pair === undefined) return null
    for (const one of new Set([spot, pair])) {
      walls.push([one, i < STALLS ? 1 : 0])
      taken.add(one)
    }
    // Attorno a una bancarella si deve poter girare.
    if (i < STALLS) for (const one of [spot, pair]) DOORS[one]!.forEach((door) => taken.add(door.to))
    if (i === STALLS - 1) {
      taken.clear()
      for (const one of [...doorstep, ...walls.map(([w]) => w)]) taken.add(one)
    }
  }
  const blocked = blocking(walls)
  const floor = SPOTS.map((_, i) => i).filter((one) => !blocked[one])
  const known = explore(blocked, start)
  if (floor.some((one) => known[one]! < 0)) return null

  // I guardiani: ognuno ha il suo pezzo di fiera, lontano dall'ingresso.
  const guards: Guard[] = []
  const walked = new Set(doorstep)
  const sentry = n >= 3 && random() < 0.6 ? 0 : -1
  for (let i = 0; i < plan.guards; i++) {
    const band = [4 + (i * (ROWS - 5)) / plan.guards, 5 + ((i + 1) * (ROWS - 5)) / plan.guards]
    const here = floor.filter((one) => SPOTS[one]!.v >= band[0]! && SPOTS[one]!.v < band[1]! && !walked.has(one))
    if (here.length < 3) return null
    let from = pickOne(here)
    if (i === sentry) {
      const looks = [0, 1, 2, 3, 4, 5, 6, 7].filter((turn) => {
        const [dx, dy] = STEPS[turn]!
        const next = spotAt(SPOTS[from]!.x + dx, SPOTS[from]!.y + dy)
        return next >= 0 && !blocked[next]
      })
      if (looks.length < 4) return null
      const first = Math.floor(random() * looks.length)
      const chosen = [0, 1, 2].map((k) => looks[(first + Math.round((k * looks.length) / 3)) % looks.length]! * 8)
      guards.push({ path: [from], pace: plan.pace, phase: 0, looks: chosen })
      walked.add(from)
      continue
    }
    // Se da lì non c'è un giro buono si prova da un'altra casella, prima di buttare via tutta la mappa.
    let ways: number[][] = []
    for (let again = 0; again < 8 && !ways.length; again++) {
      if (again) from = pickOne(here)
      const around = explore(blocked, from)
      ways = here
        .map((to) => pathTo(around, from, to)!)
        .filter((way) => way.length >= 3 && way.length <= 6 && way.every((one) => !walked.has(one)))
    }
    if (!ways.length) return null
    const path = [from, ...pickOne(ways)]
    path.forEach((one) => walked.add(one))
    const guard: Guard = { path, pace: plan.pace, phase: 0 }
    guard.phase = Math.floor(random() * filmOf({ ...guard }).length)
    guards.push(guard)
  }

  // All'inizio c'è il tempo di guardarsi intorno: nessuna torcia sull'ingresso.
  const bare: ThiefLevel = { start, exit, walls, candies: [], guards, range: plan.range + 0.2, wide, limit: plan.limit }
  const { x, y } = SPOTS[start]!
  for (let t = 0; t <= seconds(2.5); t += BEAT) if (guards.some((guard) => sees(bare, guardAt(guard, t), x, y))) return null

  // Le caramelle, lontane fra loro: più il posto è sorvegliato, più valgono.
  const level: ThiefLevel = { start, exit, walls, candies: [], guards, range: plan.range, wide, limit: plan.limit }
  const watch = watchOf(level)
  const { beats, seen } = watch
  const danger = (spot: number) => {
    let sum = 0
    for (let beat = 0; beat <= beats; beat += 4) sum += seen[beat * SPOTS.length + spot]!
    return sum
  }
  const spots: number[] = []
  const good = floor.filter((one) => !doorstep.includes(one) && SPOTS[one]!.v >= 3)
  for (let i = 0; i < plan.candies; i++) {
    const apart = good.filter((one) => spots.every((old) => Math.hypot(SPOTS[one]!.x - SPOTS[old]!.x, SPOTS[one]!.y - SPOTS[old]!.y) > 2.2))
    if (!apart.length) return null
    // Almeno metà sta dove passano le torce: se no non c'è gusto.
    const hot = apart.filter((one) => danger(one) > beats / 40)
    spots.push(pickOne(i % 2 === 0 && hot.length ? hot : apart))
  }
  level.candies = spots.sort((a, b) => danger(a) - danger(b)).map((spot, i) => ({ spot, coins: PRIZES[i]! }))
  return { level, watch }
}

/** La strada sicura, giocata davvero: nessun guardiano arriva neanche a metà del sospetto. */
function proven(level: ThiefLevel, legs: Leg[]) {
  const data = { levels: [level] }
  let world: World = { ...opening(data), since: 0 }
  for (const [beat, to] of legs) {
    while (world.tick < beat * BEAT && !world.over) {
      world = step(data, world)
      if (world.alarm.some((one) => one >= ALARM / 2)) return false
    }
    world = tap(data, world, to) ?? world
  }
  for (let i = 0; i < SLANT; i++) world = step(data, world)
  return world.over?.why === 'finito'
}

/** Di corsa, sempre verso la caramella più vicina e poi all'uscita, senza badare a nessuno: ci si salva? */
export function dash(level: ThiefLevel) {
  const data = { levels: [level] }
  const blocked = blockedOf(level)
  let world: World = { ...opening(data), since: 0 }
  while (!world.over) {
    const back = explore(blocked, world.me.from)
    const ways = level.candies.flatMap(({ spot }, i) => (world.bag.includes(i) ? [] : [pathTo(back, world.me.from, spot)!]))
    const way = ways.length ? ways.reduce((a, b) => (b.length < a.length ? b : a)) : pathTo(back, world.me.from, level.exit)!
    world = tap(data, world, way.at(-1)!) ?? world
    do world = step(data, world)
    while (world.me.long && !world.over)
  }
  return world.over.why === 'finito'
}

/** Se il caso non aiuta mai: una mappa semplice, disegnata a mano. */
const at = (u: number, v: number) => SPOTS.findIndex((one) => one.u === u && one.v === v)
const plainLevel: ThiefLevel = {
  start: at(0, 0),
  exit: at(1, ROWS - 1),
  walls: [
    [at(-2, 4), 1],
    [at(-1, 5), 1],
    [at(2, 8), 1],
    [at(1, 9), 1],
    [at(-3, 9), 0],
    [at(3, 5), 0],
    [at(0, 12), 0],
  ],
  candies: [
    { spot: at(3, 3), coins: 10 },
    { spot: at(-3, 11), coins: 20 },
    { spot: at(2, 12), coins: 30 },
  ],
  guards: [{ path: [at(-3, 7), at(-1, 7), at(1, 7), at(3, 7)], pace: 16, phase: 0 }],
  range: 2.7,
  wide: 0.8829,
  limit: seconds(45),
}

export const generateThiefData = (random: Random = Math.random): ThiefData => ({
  levels: Array.from({ length: LEVELS }, (_, n) => generateLevel(n, random)),
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

type Skill = {
  /** Quanto spesso parte in ritardo, e di quanti scatti al massimo. */
  slip?: number
  late?: number
  /** Quanto spesso, dopo ogni caramella, decide di rischiare per un'altra. */
  greed?: number
  random?: Random
}
/** Studia la strada sicura e la segue, ma con i riflessi di una persona. */
export function playThief(data: ThiefData, { slip = 0.25, late = 10, greed = 0.75, random = Math.random }: Skill = {}): ThiefMove {
  const taps: Tap[] = []
  let world = opening(data)
  let mark = 0
  const until = (tick: number) => {
    while (world.tick < tick && !world.over) world = step(data, world)
  }
  while (!world.over) {
    const level = data.levels[world.level]!
    const watch = watchOf(level)
    const here = world.level
    const more = () => world.bag.length < level.candies.length && (!world.bag.length || random() < greed)
    let on = true
    while (!world.over && world.level === here) {
      on &&= more()
      until(world.since + BEAT * Math.ceil((world.tick - world.since) / BEAT))
      const goals = on ? level.candies.filter((_, i) => !world.bag.includes(i)).map((one) => one.spot) : [level.exit]
      const beat = Math.max(0, world.tick - world.since) / BEAT
      const plan = sneak(level, watch, world.me.to, beat, goals)
      const legs = plan?.legs ?? (findPath(blockedOf(level), world.me.to, level.exit) ?? []).map((to): Leg => [0, to])
      if (!legs.length) return { taps }
      let lag = 0
      for (const [when, to] of legs) {
        const slow = random() < slip
        if (slow) lag = Math.ceil(random() * late)
        until(Math.max(world.tick, world.since + when * BEAT + lag))
        while (world.me.long && !world.over) world = step(data, world)
        const next = world.over || world.level !== here ? null : tap(data, world, to)
        if (!next) break
        taps.push([world.tick - mark, to])
        mark = world.tick
        world = next
        // Chi è partito in ritardo se ne accorge, e rifà i suoi conti.
        if (slow) break
      }
      while (world.me.long && !world.over && world.level === here) world = step(data, world)
      until(world.tick + 1)
    }
  }
  return { taps }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const sampleThiefMoves = (data: ThiefData): ThiefMove[] => [
  playThief(data, { slip: 0.03 }),
  playThief(data),
  playThief(data, { slip: 0.6, late: 20 }),
  { taps: [[START, data.levels[0]!.exit]] },
  { taps: [] },
]
