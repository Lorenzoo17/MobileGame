import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Il grande volo: si attraversa il tendone appesi alle corde. Tenendo premuto ci si aggancia all'appiglio segnato e si
 * dondola; lasciando si vola con la velocità che si ha. Chi tocca terra ha finito, a meno che non ci sia un trampolino.
 * C'è un minuto: chi resta appeso ad aspettare fa meno strada.
 * Il tempo va a scatti uguali (TICK_MS): con gli stessi comandi il volo viene identico sul telefono e sul server. Per
 * questo si usano solo le quattro operazioni e la radice, che danno gli stessi numeri dappertutto.
 *
 * Le misure sono in metri: x è la strada fatta, y l'altezza da terra.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

/** fisso; mobile: va avanti e indietro; breve: un palloncino che scoppia; elastico: tira su. */
export type HookKind = 'fisso' | 'mobile' | 'breve' | 'elastico'
/** Dove sta; per i mobili di quanto si sposta (dx, dy) e in quanti secondi fa il giro. */
export type Hook = [kind: HookKind, x: number, y: number, dx?: number, dy?: number, period?: number]
/** I cerchi di fuoco: il centro. */
export type Hoop = [x: number, y: number]
export type SwingData = { hooks: Hook[]; hoops: Hoop[]; /** Dove stanno i trampolini. */ pads: number[] }

export const GRAVITY = 15
/** Fin dove arriva la mano, e quanto è lunga al massimo la corda una volta agganciati. */
export const REACH = 9
const ROPE = { least: 2.6, most: 6.4, pull: 7 }
/** Quanto in basso si può dondolare. */
const CLEAR = 1.3
/** Chi dondola spinge un po' con le gambe. */
const PUMP = 2.6
const ELASTIC = { rest: 1.6, pull: 13 }
/** Lasciando la presa ci si dà uno slancio. */
const LEAP = 1.06
export const TOP_SPEED = 17
/** Quanti scatti regge un palloncino. */
export const POP_TICKS = 84
export const BODY = 0.5
export const PAD = { half: 1.9, high: 0.9, up: 14.5, on: 6.5 }
export const HOOP_R = 1.45
/** La pedana da cui si parte. */
export const START = { x: 0, y: 6.4 }
/** Quanto si gira in volo, in giri al secondo, secondo quanto si va forte. */
const spinAt = (speed: number) => 0.28 + speed * 0.052

export const POINTS = { hoop: 25, flip: 10 }
/** Il primo giro vale 10, il secondo dello stesso volo 20, e così via. */
export const flipPoints = (flips: number) => (POINTS.flip * flips * (flips + 1)) / 2

/** Quanto dura un volo per chi non cade: si conta da quando ci si stacca dalla pedana. */
export const FLIGHT_SECONDS = 60
export const FLIGHT_TICKS = FLIGHT_SECONDS * TICKS_PER_SECOND
/** Il tempo del server: comprende anche quello passato sulla pedana a guardare. */
export const SWING_LIMIT_MS = 180_000
/** Quanto è lungo il tendone: in un minuto nessuno arriva in fondo, nemmeno sempre alla velocità massima. */
export const LENGTH = 1_050

/** La precisione dai punti: soglie da ritoccare quando si vedranno partite vere. */
export const SWING_ACCURACY: AccuracyCurve = [
  [0, 0],
  [150, 20],
  [500, 50],
  [1_000, 80],
  [1_800, 100],
]
export const swingAccuracy = (score: number) => curveAccuracy(SWING_ACCURACY, score)

// ---------------------------------------------------------------- Il volo

export type Point = [x: number, y: number]
/** Un'onda morbida fra −1 e 1, senza il seno: quello può cambiare di un niente da un telefono all'altro. */
function wave(t: number) {
  const u = t - Math.floor(t)
  const tri = 1 - 4 * Math.abs(u - 0.5)
  return tri * (1.5 - 0.5 * tri * tri)
}
/** Dov'è un appiglio a un certo scatto. */
export function hookAt([, x, y, dx = 0, dy = 0, period = 1]: Hook, tick: number): Point {
  if (!dx && !dy) return [x, y]
  const w = wave((tick * DT) / period)
  return [x + dx * w, y + dy * w]
}

/** Quello che è appena successo: serve ai suoni e alle scritte. */
export type Happening =
  | { what: 'presa'; hook: number; flips: number; points: number }
  | { what: 'lascia' }
  | { what: 'scoppia'; hook: number }
  | { what: 'cerchio'; hoop: number; row: number; points: number }
  | { what: 'rimbalzo'; pad: number; flips: number; points: number }
  | { what: 'terra' }
  | { what: 'tempo'; flips: number; points: number }

export type Flight = {
  tick: number
  x: number
  y: number
  vx: number
  vy: number
  /** Si sta ancora in piedi sulla pedana: il tempo non conta. */
  waiting: boolean
  /** L'appiglio a cui si è agganciati, da quando, e quanto è lunga la corda. */
  hook: number | null
  since: number
  rope: number
  /** Il dito è premuto, ma non c'è ancora niente da prendere. */
  grasping: boolean
  /** Quanto si è girato in questo volo, in giri. */
  spin: number
  /** L'ultimo appiglio usato: finché ce n'è un altro, non si riprende. */
  last: number
  /** I palloncini già scoppiati. */
  popped: number[]
  /** Il primo cerchio che non si è ancora passato, e quanti di fila se ne sono presi. */
  hoop: number
  row: number
  hoops: number
  flips: number
  /** Il punto più lontano, e i punti in più. */
  far: number
  extra: number
  over: boolean
  news: Happening[]
}
export const begin = (): Flight => ({
  tick: 0,
  x: START.x,
  y: START.y,
  vx: 0,
  vy: 0,
  waiting: true,
  hook: null,
  since: 0,
  rope: 0,
  grasping: false,
  spin: 0,
  last: -1,
  popped: [],
  hoop: 0,
  row: 0,
  hoops: 0,
  flips: 0,
  far: 0,
  extra: 0,
  over: false,
  news: [],
})
export const pointsOf = (f: Flight) => Math.floor(Math.max(0, f.far)) + f.extra

/** L'indice del primo elemento oltre x (sono in ordine). */
function firstPast<T>(list: readonly T[], x: number, at: (item: T) => number) {
  let [low, high] = [0, list.length]
  while (low < high) {
    const mid = (low + high) >> 1
    if (at(list[mid]!) < x) low = mid + 1
    else high = mid
  }
  return low
}

/**
 * L'appiglio che si prenderebbe premendo adesso: fra quelli a portata e più in alto, il più vicino a un punto un po'
 * più avanti di chi vola. È quello che lo schermo segna. null: niente a portata.
 */
export function targetOf({ hooks }: SwingData, f: Flight): number | null {
  let [best, least] = [null as number | null, Infinity]
  for (let i = firstPast(hooks, f.x - REACH - 3, (h) => h[1]); i < hooks.length && hooks[i]![1] < f.x + REACH + 3; i++) {
    if (f.popped.includes(i)) continue
    const [hx, hy] = hookAt(hooks[i]!, f.tick)
    const [dx, dy] = [hx - f.x, hy - f.y]
    if (dy < 0.6 || dx * dx + dy * dy > REACH * REACH) continue
    const ahead = dx - 3.5
    // Quello appena lasciato è l'ultima scelta.
    const far = ahead * ahead + dy * dy * 0.4 + (i === f.last ? 60 : 0) + (dx < -1.5 ? 25 : 0)
    if (far < least) [best, least] = [i, far]
  }
  return best
}

function settle(f: Flight) {
  const flips = Math.floor(f.spin + 0.2)
  const points = flipPoints(flips)
  f.flips += flips
  f.extra += points
  f.spin = 0
  return { flips, points }
}

function release(f: Flight) {
  f.last = f.hook!
  f.hook = null
  f.grasping = false
  f.spin = 0
  f.vx *= LEAP
  f.vy *= LEAP
}

/** Uno scatto: cambia f. held: il dito è premuto. */
export function step(data: SwingData, f: Flight, held: boolean) {
  f.news = []
  if (f.waiting) {
    if (!held) return
    f.waiting = false
  }
  f.tick++

  if (!held && f.hook !== null) {
    release(f)
    f.news.push({ what: 'lascia' })
  }
  if (!held) f.grasping = false
  else if (f.hook === null) {
    f.grasping = true
    const target = targetOf(data, f)
    if (target !== null) {
      const [hx, hy] = hookAt(data.hooks[target]!, f.tick)
      // Le capriole valgono solo andando avanti: riprendendo lo stesso appiglio non si conta niente.
      if (target === f.last) f.spin = 0
      f.hook = target
      f.since = f.tick
      f.rope = Math.sqrt((hx - f.x) * (hx - f.x) + (hy - f.y) * (hy - f.y))
      f.news.push({ what: 'presa', hook: target, ...settle(f) })
    }
  }

  const before = f.x
  f.vy -= GRAVITY * DT
  if (f.hook !== null) {
    const hook = data.hooks[f.hook]!
    const [hx, hy] = hookAt(hook, f.tick)
    const [px, py] = hookAt(hook, f.tick - 1)
    const [ax, ay] = [(hx - px) / DT, (hy - py) / DT]
    if (hook[0] === 'elastico') {
      const [dx, dy] = [hx - f.x, hy - f.y]
      const far = Math.sqrt(dx * dx + dy * dy) + 1e-9
      const pull = Math.max(0, far - ELASTIC.rest) * ELASTIC.pull * DT
      f.vx += (dx / far) * pull
      f.vy += (dy / far) * pull
      f.x += f.vx * DT
      f.y += f.vy * DT
      f.rope = far
    } else {
      // Spinge nel verso in cui sta già dondolando.
      const speed = Math.sqrt(f.vx * f.vx + f.vy * f.vy) + 1e-9
      const push = speed < 11 ? PUMP * DT : 0
      f.vx += (f.vx / speed) * push
      f.vy += (f.vy / speed) * push
      f.x += f.vx * DT
      f.y += f.vy * DT
      // La corda si accorcia in fretta fino alla misura giusta: né troppo lunga, né che faccia strisciare per terra.
      const want = Math.max(ROPE.least, Math.min(ROPE.most, hy - CLEAR))
      if (f.rope > want) f.rope = Math.max(want, f.rope - ROPE.pull * DT)
      const [dx, dy] = [f.x - hx, f.y - hy]
      const far = Math.sqrt(dx * dx + dy * dy) + 1e-9
      if (far > f.rope) {
        const [nx, ny] = [dx / far, dy / far]
        f.x = hx + nx * f.rope
        f.y = hy + ny * f.rope
        const out = (f.vx - ax) * nx + (f.vy - ay) * ny
        if (out > 0) {
          f.vx -= out * nx
          f.vy -= out * ny
        }
      }
    }
    if (hook[0] === 'breve' && f.tick - f.since >= POP_TICKS) {
      f.popped = [...f.popped.slice(-3), f.hook]
      f.news.push({ what: 'scoppia', hook: f.hook })
      release(f)
    }
  } else {
    f.x += f.vx * DT
    f.y += f.vy * DT
    f.spin += spinAt(Math.sqrt(f.vx * f.vx + f.vy * f.vy)) * DT
  }
  const speed = Math.sqrt(f.vx * f.vx + f.vy * f.vy)
  if (speed > TOP_SPEED) {
    f.vx *= TOP_SPEED / speed
    f.vy *= TOP_SPEED / speed
  }

  // I cerchi: conta passare da una parte all'altra del loro piano, dentro al buco.
  const hoop = data.hoops[f.hoop]
  if (hoop && f.x >= hoop[0]) {
    f.hoop++
    if (before < hoop[0] && Math.abs(f.y - hoop[1]) < HOOP_R) {
      f.row++
      f.hoops++
      const points = POINTS.hoop * Math.min(4, f.row)
      f.extra += points
      f.news.push({ what: 'cerchio', hoop: f.hoop - 1, row: f.row, points })
    } else f.row = 0
  }
  f.far = Math.max(f.far, f.x)

  if (f.vy < 0 && f.y < PAD.high + BODY) {
    const pad = firstPast(data.pads, f.x - PAD.half, (x) => x)
    if (data.pads[pad] !== undefined && Math.abs(data.pads[pad] - f.x) <= PAD.half && f.y > PAD.high - 0.6) {
      if (f.hook !== null) release(f)
      f.y = PAD.high + BODY
      f.vy = PAD.up
      f.vx = Math.max(PAD.on, f.vx)
      f.last = -1
      f.news.push({ what: 'rimbalzo', pad, ...settle(f) })
    }
  }
  if (f.y <= BODY) {
    f.y = BODY
    f.over = true
    f.news.push({ what: 'terra' })
  }
  if (!f.over && f.tick >= FLIGHT_TICKS) {
    f.over = true
    // Le capriole già fatte in aria valgono lo stesso.
    f.news.push({ what: 'tempo', ...settle(f) })
  }
}

// ---------------------------------------------------------------- Le mosse

/**
 * Quando si preme e quando si lascia, a turno, ognuno in scatti da quello prima. Il primo è quando si parte: il tempo
 * passato sulla pedana non conta, quindi è sempre 0.
 */
export const MAX_TURNS = 1_000
export const swingMoveSchema = z.strictObject({ turns: z.array(z.int().min(0).max(FLIGHT_TICKS)).max(MAX_TURNS) })
export type SwingMove = z.infer<typeof swingMoveSchema>

/** Il volo intero; each lo vede dopo ogni scatto. null se le mosse non tornano. */
export function fly(data: SwingData, { turns }: SwingMove, each?: (f: Flight) => void) {
  // Premere e lasciare nello stesso scatto non si può.
  if (turns.some((t, i) => (i ? t < 1 : t !== 0))) return null
  const f = begin()
  if (!turns.length) return f
  let held = false
  let next = 0
  let at = 0
  while (!f.over) {
    if (next < turns.length && f.tick === at + turns[next]!) {
      at += turns[next++]!
      held = !held
    }
    step(data, f, held)
    each?.(f)
  }
  // Dopo la caduta non si può premere più niente.
  return next < turns.length ? null : f
}
export function countSwing(data: SwingData, move: SwingMove) {
  const end = fly(data, move)
  return end && { score: pointsOf(end), tiebreak: 0 }
}
/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export function acceptableSwing(data: SwingData, move: SwingMove, elapsedMs: number) {
  const end = fly(data, move)
  return !!end && end.tick * TICK_MS <= elapsedMs + 300
}

// ---------------------------------------------------------------- Il tendone del giorno

type Random = () => number
const round2 = (n: number) => Math.round(n * 100) / 100
/** Da quanti metri compare ogni novità. */
export const FROM = { hoops: 25, pads: 55, mobile: 90, elastico: 45, breve: 150 }
/** Quanto è difficile a tanti metri, da 0 a 1. */
const hardAt = (x: number) => x / (x + 420)

function layOut(random: Random): SwingData {
  const between = (a: number, b: number) => a + random() * (b - a)
  const hooks: Hook[] = [['fisso', 4.6, 11.2]]
  const hoops: Hoop[] = []
  const pads: number[] = []
  let x = 4.6
  let y = 11.2
  let same = 0
  for (let n = 1; x < LENGTH + 30; n++) {
    const hard = hardAt(x)
    const odds: [HookKind, number][] = [
      ['mobile', x > FROM.mobile ? 0.12 + hard * 0.25 : 0],
      ['breve', x > FROM.breve ? 0.1 + hard * 0.3 : 0],
      ['elastico', x > FROM.elastico ? 0.17 : 0],
    ]
    let kind: HookKind = 'fisso'
    let dice = random()
    for (const [k, p] of odds) {
      if (dice < p && kind === 'fisso') kind = k
      dice -= p
    }
    // Mai due elastici di fila, e ogni tanto un appiglio normale per riprendere fiato.
    if (hooks.at(-1)![0] === 'elastico' && kind === 'elastico') kind = 'fisso'
    same = kind === 'fisso' ? 0 : same + 1
    if (same > 2) [kind, same] = ['fisso', 0]
    const pad = x > FROM.pads && random() < 0.2 && hooks.at(-1)![0] !== 'elastico'
    const gap = pad ? between(12.5, 14.5) : n < 5 ? between(6.4, 7.2) : between(6.8, 8) + hard * between(1.8, 4.6)
    const from = x
    x += gap
    const was = y
    y = Math.max(8.6, Math.min(12.6, pad ? between(9, 10.4) : was + between(-1.6, 1.6) - (was - 10.6) * 0.25))
    if (kind === 'elastico') y = Math.max(y, 10.6)
    if (kind === 'mobile') {
      const across = random() < 0.55
      const size = between(1.1, 1.5 + hard * 1.3)
      hooks.push([kind, round2(x), round2(y), across ? round2(size) : 0, across ? 0 : round2(size * 0.8), round2(between(3.4, 4.6) - hard)])
    } else hooks.push([kind, round2(x), round2(y)])
    // Sotto ai primi salti c'è sempre un trampolino che salva chi cade; poi sempre meno spesso.
    const net = !pad && (n < 6 || random() < 0.3 * (1 - hard))
    if (pad || net) pads.push(round2(from + gap * between(0.46, 0.56)))
    if (!pad && from > FROM.hoops && random() < 0.42)
      hoops.push([round2(from + gap * between(0.48, 0.62)), round2(Math.min(was, y) - between(2.2, 4))])
  }
  return { hooks, hoops, pads }
}
/** Fin dove il tendone è provato prima di darlo a qualcuno. */
const PROVEN = 450
/** Un tendone a caso, dove chi sa volare arriva di sicuro lontano. */
export function generateSwingData(random: Random = Math.random): SwingData {
  let best = layOut(random)
  let far = -1
  for (let tries = 0; tries < 12 && far < PROVEN; tries++) {
    const data = tries ? layOut(random) : best
    const reached = fly(data, playSwing(data, PROVEN, PERFECT))!.far
    if (reached > far) [best, far] = [data, reached]
  }
  return best
}

// ---------------------------------------------------------------- Chi gioca da solo

export type Hand = {
  /** Di quanti scatti sbaglia il momento, in media. */
  shake: number
  /** Quante volte non guarda dove finirà. */
  slip: number
}
const PERFECT: Hand = { shake: 0, slip: 0 }

const copyOf = (f: Flight): Flight => ({ ...f, news: [] })
/** Vola senza toccare niente finché non c'è un appiglio nuovo da prendere; dà quando, o null se si cade prima. */
function glide(data: SwingData, f: Flight, patience: number) {
  let best: { at: number; worth: number } | null = null
  const extra = f.extra
  for (let i = 1; i < 260 && !f.over; i++) {
    step(data, f, false)
    const target = targetOf(data, f)
    if (target === null || target === f.last) continue
    const [hx, hy] = hookAt(data.hooks[target]!, f.tick)
    // Conviene agganciarsi prima dell'appiglio, alti e veloci.
    const behind = hx - f.x
    if (behind < 0.5) continue
    const room = f.y > 2.6 ? 0 : -6
    const worth =
      hx * 1 + f.vx * 0.5 + Math.min(hy - 1.5, f.y) * 0.5 + behind * 0.25 + room + (f.extra - extra) * 0.08 + (f.vy < -9 ? -3 : 0)
    if (!best || worth > best.worth) best = { at: i, worth }
    else if (i > best.at + patience) break
  }
  return best
}

/** Un volo di qualcuno che per ogni corda immagina dove finirebbe lasciandola. Serve per le prove e per i tendoni. */
export function playSwing(data: SwingData, metres = Infinity, hand: Hand = { shake: 2, slip: 0 }, random: Random = Math.random): SwingMove {
  const f = begin()
  const turns = [0]
  let last = 0
  let held = true
  const miss = () => Math.round((random() + random() + random() - 1.5) * hand.shake * 1.6)
  const mark = () => {
    turns.push(f.tick - last)
    last = f.tick
    held = !held
  }
  const run = (ticks: number) => {
    for (let i = 0; i < ticks && !f.over; i++) step(data, f, held)
  }
  run(1)
  while (!f.over && f.far < metres && turns.length < MAX_TURNS - 4) {
    if (f.hook === null) {
      const plan = glide(data, copyOf(f), 14)
      run(Math.max(1, (plan?.at ?? 400) + (plan ? miss() : 0)))
      if (f.over) break
      mark()
      run(1)
      // Premuto troppo presto: si resta a mano tesa finché arriva qualcosa.
      while (!f.over && f.hook === null) run(1)
      continue
    }
    const mind = copyOf(f)
    const hook = f.hook
    /** Quanto conviene lasciare fra i × 3 scatti. */
    const worths: number[] = []
    const careless = random() < hand.slip
    for (let i = 1; i < 200 && !mind.over && mind.hook === hook; i++) {
      step(data, mind, true)
      if (i % 3 || mind.hook !== hook) continue
      const plan = i < 8 ? null : glide(data, copyOf(mind), 14)
      worths.push(plan ? plan.worth - i * 0.035 : -50)
    }
    // Il momento buono è quello dove va bene anche sbagliando di poco.
    const safe = worths.map((w, i) => w * 0.3 + Math.min(...worths.slice(Math.max(0, i - 2), i + 3)))
    const when = (safe.indexOf(Math.max(...safe)) + 1) * 3 || 60
    run(Math.max(1, (careless ? 25 + Math.floor(random() * 60) : when) + miss()))
    if (f.over) break
    if (f.hook === null) {
      // Il palloncino è scoppiato mentre si aspettava: il dito è ancora giù.
      if (held) mark()
      run(1)
      continue
    }
    mark()
    run(1)
  }
  // Chi si ferma prima lascia andare e cade.
  if (!f.over && held) mark()
  return { turns }
}

export const sampleSwingMoves = (data: SwingData): SwingMove[] => [
  ...[600, 200, 60].map((metres) => playSwing(data, metres)),
  { turns: [] },
]
