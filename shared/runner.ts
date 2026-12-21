import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Corsa al tramonto: il personaggio corre da solo verso destra, sempre più veloce. Un tocco lo fa saltare; tenendo
 * premuto salta più in alto. Si sale sulle piattaforme e sulle casse, si saltano le spine e gli animali, e sotto gli
 * uccelli si passa restando a terra. Ogni metro è un punto, al primo urto è finita.
 * Il tempo va a scatti uguali (TICK_MS): con gli stessi tocchi la corsa viene identica sul telefono e sul server.
 *
 * Le misure sono in metri: x è la strada fatta, y l'altezza da terra (le spine stanno in fondo alle buche).
 * La velocità dipende solo da x, quindi a ogni scatto si è sempre allo stesso punto, saltando o no.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

/** Quanto è lunga la corsa: molto più di quanto si riesca a fare. */
export const LENGTH = 1_500
/** I primi metri sono liberi, per prendere la mano. */
export const CALM = 18

export type ThingKind = 'riccio' | 'staccionata' | 'mucca' | 'uccello'
/** Un animale o un oggetto: x è il suo centro, y dove poggia (gli uccelli volano). */
export type Thing = { kind: ThingKind; x: number; y: number }
/** Una piattaforma sospesa (ci si passa sotto e da sotto la si attraversa) o una cassa (piena fino a terra). */
export type Ledge = { kind: 'piattaforma' | 'cassa'; from: number; to: number; y: number }
/** Le buche con le spine sul fondo: da..a. */
export type Pit = [from: number, to: number]
export type Pace = { start: number; gain: number; metres: number }
export type RunnerData = { pits: Pit[]; ledges: Ledge[]; things: Thing[]; pace: Pace }
/** I tocchi: quanti scatti di attesa, poi per quanti scatti si tiene premuto, e così via. */
export type RunnerMove = { presses: number[] }

/** Le misure di ogni animale o oggetto: larghezza e altezza. */
export const SIZES: Record<ThingKind, [w: number, h: number]> = {
  riccio: [0.9, 0.62],
  staccionata: [0.5, 1.05],
  mucca: [1.9, 1.3],
  uccello: [0.9, 0.55],
}
/** Il personaggio, per gli urti: un po' più piccolo del disegno, così si perdona una sfiorata. */
export const BODY = { w: 0.6, h: 0.86 }
/** Quanto si perdona sugli ostacoli. */
const SLACK = 0.08

const GRAVITY = 40
const JUMP = 11.2
/** Tenendo premuto, all'inizio del salto la gravità pesa meno: si va più in alto. */
const HOLD_TICKS = 15
const HOLD_GRAVITY = 0.35
const MAX_FALL = 24
/** Un tocco appena dopo aver lasciato il bordo vale ancora; uno appena prima di atterrare parte all'atterraggio. */
const COYOTE = 6
const BUFFER = 8
/** Sotto questa altezza si è finiti sulle spine. */
const SPIKES = -0.35

export const MAX_PRESSES = 1_600
export const RUNNER_LIMIT_MS = 600_000

/** La precisione: metri fatti → percentuale. Si ritocca qui. */
export const RUNNER_ACCURACY: AccuracyCurve = [
  [0, 0],
  [50, 20],
  [150, 50],
  [300, 80],
  [500, 100],
]
export const runnerAccuracy = (score: number) => curveAccuracy(RUNNER_ACCURACY, score)

/** Quanto è cresciuta la difficoltà a una certa distanza: da 0 alla partenza verso 1, senza arrivarci mai. */
const grown = (x: number, metres: number) => 1 - Math.exp(-Math.max(0, x) / metres)
/** La velocità delle corse nuove: si ritocca qui. */
export const PACE: Pace = { start: 7, gain: 8, metres: 200 }
export const speedAt = ({ pace }: Pick<RunnerData, 'pace'>, x: number) => pace.start + pace.gain * grown(x, pace.metres)

// ---------------------------------------------------------------- Il personaggio

export type Runner = {
  tick: number
  x: number
  y: number
  vy: number
  /** Su cosa poggia: -1 il prato, poi le piattaforme e le casse per indice; null in aria. */
  on: number | null
  pressed: boolean
  hold: number
  coyote: number
  buffer: number
}
export type Hit = ThingKind | 'spine' | 'cassa'

export const START: Runner = { tick: 0, x: 0, y: 0, vy: 0, on: -1, pressed: false, hold: 0, coyote: 0, buffer: 0 }

const overlaps = (a0: number, a1: number, b0: number, b1: number) => a0 < b1 && b0 < a1
const feet = (x: number): [number, number] => [x - BODY.w / 2, x + BODY.w / 2]

/** Il prato c'è dove non ci sono buche: il personaggio ci sta finché un pezzo dei piedi poggia. */
const onGrass = ({ pits }: RunnerData, x: number) => {
  const [a, b] = feet(x)
  return !pits.some(([from, to]) => a >= from && b <= to)
}
const onLedge = (ledge: Ledge, x: number) => overlaps(...feet(x), ledge.from, ledge.to)

/** Uno scatto. press: si comincia a premere adesso; release: si lascia. */
export function step(data: RunnerData, before: Runner, press = false, release = false): Runner {
  const r = { ...before, tick: before.tick + 1 }
  if (press) {
    r.pressed = true
    r.buffer = BUFFER
  }
  if (release) r.pressed = false
  if (r.buffer > 0 && (r.on !== null || r.coyote > 0)) {
    r.vy = JUMP
    r.on = null
    r.coyote = 0
    r.buffer = 0
    r.hold = r.pressed ? HOLD_TICKS : 0
  }
  if (!r.pressed) r.hold = 0
  r.x = before.x + speedAt(data, before.x) * DT
  if (r.on === null) {
    const pull = r.hold > 0 && r.vy > 0 ? GRAVITY * HOLD_GRAVITY : GRAVITY
    r.vy = Math.max(-MAX_FALL, r.vy - pull * DT)
    r.hold = Math.max(0, r.hold - 1)
    const y = r.y + r.vy * DT
    if (r.vy <= 0) {
      // Si atterra su quello che si incontra scendendo, se ci si era sopra un attimo prima.
      const tops = [
        ...(onGrass(data, r.x) ? [{ i: -1, y: 0 }] : []),
        ...data.ledges.flatMap((ledge, i) => (onLedge(ledge, r.x) ? [{ i, y: ledge.y }] : [])),
      ].filter((top) => top.y <= r.y + 1e-9 && top.y >= y)
      const top = tops.sort((a, b) => b.y - a.y)[0]
      if (top) {
        r.y = top.y
        r.vy = 0
        r.on = top.i
      } else r.y = y
    } else r.y = y
  } else {
    const still = r.on === -1 ? onGrass(data, r.x) : onLedge(data.ledges[r.on]!, r.x)
    if (!still) {
      r.on = null
      r.coyote = COYOTE
      r.vy = 0
    }
  }
  if (r.on === null) r.coyote = Math.max(0, r.coyote - (before.on === null ? 1 : 0))
  r.buffer = Math.max(0, r.buffer - 1)
  return r
}

/** Contro cosa sta sbattendo il personaggio, se sta sbattendo. */
export function hitOf(data: RunnerData, { x, y }: Runner): Hit | null {
  if (y < SPIKES) return 'spine'
  const [a, b] = feet(x)
  for (const thing of data.things) {
    if (thing.x < x - 3 || thing.x > x + 3) continue
    const [w, h] = SIZES[thing.kind]
    if (overlaps(a, b, thing.x - w / 2 + SLACK, thing.x + w / 2 - SLACK) && overlaps(y, y + BODY.h, thing.y + SLACK, thing.y + h - SLACK))
      return thing.kind
  }
  // Una cassa presa di lato: sopra ci si sale, contro il fianco si sbatte.
  for (const ledge of data.ledges)
    if (ledge.kind === 'cassa' && overlaps(a, b, ledge.from + SLACK, ledge.to - SLACK) && y < ledge.y - 0.2) return 'cassa'
  return null
}

export type Run = { trace: Runner[]; hit: Hit | null }

/** I tocchi come momenti: quando si preme e per quanti scatti. */
export function pressesOf({ presses }: RunnerMove) {
  const list: { at: number; hold: number }[] = []
  let tick = 0
  for (let i = 0; i + 1 < presses.length + 1; i += 2) {
    tick += presses[i]!
    const hold = presses[i + 1] ?? Infinity
    list.push({ at: tick, hold })
    tick += hold === Infinity ? 0 : hold
  }
  return list
}

/** La corsa intera, scatto per scatto, fino all'urto (o alla fine: hit è null). */
export function race(data: RunnerData, move: RunnerMove): Run {
  const list = pressesOf(move)
  const trace = [START]
  let runner = START
  let next = 0
  while (runner.x < LENGTH) {
    const press = list[next]
    const down = press?.at === runner.tick
    const up = !!press && press.at + press.hold === runner.tick
    if (up) next++
    runner = step(data, runner, down, up)
    if (down && press.hold === 0) next++
    trace.push(runner)
    const hit = hitOf(data, runner)
    if (hit) return { trace, hit }
  }
  return { trace, hit: null }
}

/** I metri fatti; a parità, i centimetri in più. */
export function countRunner(data: RunnerData, move: RunnerMove) {
  if (move.presses.some((n, i) => n < (i % 2 ? 1 : i === 0 ? 0 : 1))) return null
  const x = Math.max(0, Math.min(LENGTH, race(data, move).trace.at(-1)!.x))
  return { score: Math.floor(x), tiebreak: Math.floor((x % 1) * 100) }
}

export const runnerMoveSchema = z.strictObject({
  presses: z.array(z.number().int().min(0).max(60_000)).max(MAX_PRESSES),
})

/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export const acceptableRunner = (data: RunnerData, move: RunnerMove, elapsedMs: number) =>
  countRunner(data, move) !== null && race(data, move).trace.at(-1)!.tick * TICK_MS <= elapsedMs + 300

// ---------------------------------------------------------------- Il corridore che sa tutto

type Jump = { at: number; hold: number }
const key = (r: Runner) => `${r.tick}:${r.on}`
/** Le altezze di salto che prova: un tocco, a metà, tenuto. */
const HOLDS = [0, 1, 8, HOLD_TICKS]

/** Da un punto in cui si è a terra, si va avanti finché si è di nuovo a terra (o si sbatte). */
function flight(data: RunnerData, from: Runner, hold: number | null, until: number) {
  let r = from
  let first = true
  while (r.x < until) {
    const down = hold !== null && first
    const up = hold !== null && r.tick === from.tick + Math.max(1, hold)
    r = step(data, r, down, up)
    if (hitOf(data, r)) return null
    if (!first && r.on !== null) return r
    if (first && r.on !== null && hold === null) return r
    first = false
  }
  return r
}

/**
 * Una strada che arriva fino a until, partendo da terra: per ogni momento prova a correre, poi i salti.
 * null se non ce n'è. Serve a controllare che la corsa si possa fare, e per le partite di esempio.
 */
export function plan(data: RunnerData, from: Runner = START, until = LENGTH): Jump[] | null {
  const dead = new Set<string>()
  type Frame = { r: Runner; option: number; jump: Jump | null }
  const stack: Frame[] = [{ r: from, option: 0, jump: null }]
  let budget = 400_000
  while (stack.length) {
    const top = stack.at(-1)!
    if (top.r.x >= until) return stack.flatMap((f) => (f.jump ? [f.jump] : []))
    if (--budget < 0) return null
    if (top.option > HOLDS.length) {
      dead.add(key(top.r))
      stack.pop()
      continue
    }
    const option = top.option++
    const hold = option === 0 ? null : HOLDS[option - 1]!
    const next = flight(data, top.r, hold, until)
    if (!next || dead.has(key(next))) continue
    stack.push({ r: next, option: 0, jump: hold === null ? null : { at: top.r.tick, hold } })
  }
  return null
}

/** I salti come li manda il telefono. */
export function movesOf(jumps: Jump[]): RunnerMove {
  const presses: number[] = []
  let tick = 0
  for (const { at, hold } of jumps) {
    presses.push(at - tick, Math.max(1, hold))
    tick = at + Math.max(1, hold)
  }
  return { presses }
}

/** Una corsa giocata bene fino a metres; poi non si tocca più. */
export function playRunner(data: RunnerData, metres = LENGTH): RunnerMove {
  return movesOf(plan(data, START, metres) ?? [])
}

// ---------------------------------------------------------------- La corsa del giorno

type Random = () => number
const round2 = (n: number) => Math.round(n * 100) / 100 + 0
const between = (random: Random, a: number, b: number) => a + (b - a) * random()

type Course = Omit<RunnerData, 'pace'>
type Pattern = { from: number; build: (x: number, v: number, d: number, random: Random, c: Course) => number }

/** Gli ostacoli, dal più facile; from è la difficoltà da cui possono uscire. Ognuno mette i suoi pezzi e dice dove finisce. */
const PATTERNS: Pattern[] = [
  {
    from: 0,
    build: (x, _v, _d, _r, c) => {
      c.things.push({ kind: 'riccio', x, y: 0 })
      return x + 1
    },
  },
  {
    from: 0,
    build: (x, _v, d, random, c) => {
      const w = between(random, 1.6, 2.2 + 2 * d)
      c.pits.push([x, x + w])
      return x + w
    },
  },
  {
    from: 0.08,
    build: (x, _v, _d, _r, c) => {
      c.things.push({ kind: 'staccionata', x, y: 0 })
      return x + 0.5
    },
  },
  {
    from: 0.3,
    build: (x, _v, _d, _r, c) => {
      c.things.push({ kind: 'uccello', x, y: 1.22 })
      return x + 1
    },
  },
  {
    from: 0.18,
    build: (x, _v, _d, _r, c) => {
      c.things.push({ kind: 'mucca', x: x + 0.95, y: 0 })
      return x + 1.9
    },
  },
  {
    // Due ricci: si atterra in mezzo e si risalta subito.
    from: 0.2,
    build: (x, v, d, random, c) => {
      const gap = v * between(random, 0.62, 0.85 - 0.12 * d)
      c.things.push({ kind: 'riccio', x, y: 0 }, { kind: 'riccio', x: x + gap, y: 0 })
      return x + gap + 1
    },
  },
  {
    // Come nel disegno: una cassa, poi le spine con le piattaforme sopra, a scalini.
    from: 0.15,
    build: (x, v, d, random, c) => {
      c.ledges.push({ kind: 'cassa', from: x, to: x + 2.2, y: 0.9 })
      let at = x + 2.2
      const steps = 2 + Math.floor(random() * (1.6 + 2 * d))
      const start = at
      let y = 0.9
      for (let i = 0; i < steps; i++) {
        at += v * between(random, 0.12, 0.17 + 0.05 * d)
        y = Math.max(1.2, Math.min(2.8, y + (random() < 0.6 ? 0.7 : -0.7)))
        const w = v * between(random, 0.6 - 0.1 * d, 0.85 - 0.15 * d)
        c.ledges.push({ kind: 'piattaforma', from: round2(at), to: round2(at + w), y: round2(y) })
        at += w
      }
      at += between(random, 0.8, 1.6)
      c.pits.push([round2(start), round2(at)])
      return at
    },
  },
  {
    // Un riccio e subito un uccello: un salto corto, poi giù.
    from: 0.35,
    build: (x, v, _d, random, c) => {
      const gap = v * between(random, 0.6, 0.72)
      c.things.push({ kind: 'riccio', x, y: 0 }, { kind: 'uccello', x: x + gap, y: 1.22 })
      return x + gap + 1
    },
  },
  {
    // Una buca con un uccello sopra: va saltata bassa.
    from: 0.45,
    build: (x, _v, _d, random, c) => {
      const w = between(random, 1.8, 2.4)
      c.pits.push([x, x + w])
      c.things.push({ kind: 'uccello', x: x + w / 2, y: 2.6 })
      return x + w
    },
  },
  {
    // Una piattaforma con un riccio sopra, sopra una buca.
    from: 0.5,
    build: (x, _v, _d, random, c) => {
      const w = between(random, 4, 5)
      c.pits.push([x, x + w + 1.6])
      c.ledges.push({ kind: 'piattaforma', from: round2(x + 0.8), to: round2(x + 0.8 + w), y: 1.3 })
      c.things.push({ kind: 'riccio', x: round2(x + 0.8 + w * between(random, 0.45, 0.6)), y: 1.3 })
      return x + w + 1.6
    },
  },
]

function makeCourse(pace: Pace, random: Random): Course {
  const c: Course = { pits: [], ledges: [], things: [] }
  let x = CALM
  while (x < LENGTH) {
    const d = grown(x, 130)
    const v = pace.start + pace.gain * grown(x, pace.metres)
    const ready = PATTERNS.filter((p) => p.from <= d)
    // Più si va avanti, più escono i pezzi difficili (quelli in fondo alla lista).
    const weights = ready.map((_, i) => 1 + 3 * d * (i / PATTERNS.length))
    let pick = random() * weights.reduce((a, b) => a + b, 0)
    const pattern = ready.find((_, i) => (pick -= weights[i]!) < 0) ?? ready.at(-1)!
    const lists = [c.pits.length, c.ledges.length, c.things.length]
    const end = pattern.build(round2(x), v, d, random, c)
    for (const thing of c.things.slice(lists[2])) thing.x = round2(thing.x)
    for (const pit of c.pits.slice(lists[0])) [pit[0], pit[1]] = [round2(pit[0]), round2(pit[1])]
    x = end + v * between(random, 0.6, 1) * (1.1 - 0.62 * d) + 1.2
  }
  return c
}

/**
 * La corsa del giorno. Il corridore che sa tutto la prova: dove resta bloccato si toglie il pezzo che lo blocca,
 * finché arriva in fondo. Così si può sempre fare tutta.
 */
export function generateRunnerData(random: Random = Math.random): RunnerData {
  const data: RunnerData = { ...makeCourse(PACE, random), pace: PACE }
  for (let tries = 0; tries < 200; tries++) {
    const { trace } = race(data, playRunner(data))
    const x = trace.at(-1)!.x
    if (x >= LENGTH) break
    // Il pezzo più vicino al punto dove si ferma, poco più avanti.
    const near = (a: number, b: number) => a < x + 6 && b > x - 8
    const pit = data.pits.findIndex(([a, b]) => near(a, b))
    const things = data.things.filter((t) => near(t.x - 1, t.x + 1))
    const ledges = data.ledges.filter((l) => near(l.from, l.to))
    if (pit < 0 && !things.length && !ledges.length) break
    if (things.length) data.things = data.things.filter((t) => !things.includes(t))
    else if (pit >= 0) data.pits.splice(pit, 1)
    else data.ledges = data.ledges.filter((l) => !ledges.includes(l))
  }
  return data
}

export const sampleRunnerMoves = (data: RunnerData): RunnerMove[] => [
  ...[400, 160, 70, 25].map((metres) => playRunner(data, metres)),
  { presses: [] },
]
