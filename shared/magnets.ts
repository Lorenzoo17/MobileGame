import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Magneti impazziti: una pallina di ferro scende in una macchina della fiera, sempre più in fretta. Ai lati ci sono due
 * magneti che si accendono tenendo premuto: tirano la pallina, e più è vicina più tirano forte. Si passa negli anelli;
 * ogni anello mancato e ogni riccio toccato costa un cuore. I funghi di gomma la fanno rimbalzare, i magneti blu la
 * respingono. Senza cuori la partita finisce.
 * Il tempo va a scatti uguali (TICK_MS): con gli stessi tocchi la discesa viene identica sul telefono e sul server. Per
 * questo qui si usano solo le quattro operazioni e la radice, che danno gli stessi numeri dappertutto.
 *
 * Le misure sono in metri: x va da 0 (magnete di sinistra) a WIDTH, y è la strada fatta in discesa.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

export const WIDTH = 9
/** Quanti anelli si preparano: molti più di quanti se ne riescano a passare. */
export const RINGS = 300
export const HEARTS = 3
export const BALL = 0.52

/** Un valore che cambia scendendo: parte da from e si avvicina a to; a metà strada ci arriva dopo half anelli. */
export type Drift = { from: number; to: number; half: number }
export type Flow = {
  /** Metri al secondo in discesa. */
  speed: Drift
  /** Mezza larghezza degli anelli. */
  hoop: Drift
}
/** Fungo di gomma, riccio di ferro, magnete che respinge. */
export type Kind = 'fungo' | 'riccio' | 'blu'
export type Thing = [kind: Kind, x: number, y: number]
export type Hoop = [x: number, y: number, half: number]
/** Le misure stanno nei dati: ritoccarle non cambia le partite già giocate. Cose e anelli vanno dall'alto in basso. */
export type MagnetsData = { hoops: Hoop[]; things: Thing[]; speed: Drift; feel?: Feel }
/** Come si muove la pallina. */
export type Feel = {
  /** Quanto tira un magnete da attaccato, e a che distanza la forza è dimezzata. */
  pull: number
  reach: number
  /** Quante volte più forte tira quando la pallina va dall'altra parte: così si cambia lato di colpo. */
  turn: number
  /** Quanto frena l'aria con un magnete acceso, e a magneti spenti. */
  drag: number
  glide: number
  /** La velocità di lato più alta. */
  side: number
  /** Quanto spinge un magnete blu, e quanto rimanda un fungo. */
  push: number
  kick: number
}
/** Quali magneti sono accesi: 0 nessuno, 1 sinistra, 2 destra, 3 tutti e due. */
export type Pull = 0 | 1 | 2 | 3
/** Ogni cambio dei magneti: gli scatti passati dal cambio prima × 4 + quali sono accesi da lì in poi. Si parte spenti. */
export type MagnetsMove = { turns: number[] }

export const FLOW: Flow = {
  speed: { from: 6.4, to: 15, half: 50 },
  hoop: { from: 1.7, to: 0.8, half: 40 },
}
export const driftAt = ({ from, to, half }: Drift, n: number) => from + ((to - from) * n) / (n + half)

export const FEEL: Feel = { pull: 80, reach: 5, turn: 2.2, drag: 1.4, glide: 5, side: 17, push: 62, kick: 11 }
/** Le sfide nate prima che il movimento stesse nei dati: restano com'erano. */
const FIRST_FEEL: Feel = { pull: 30, reach: 3.4, turn: 1, drag: 1.5, glide: 1.5, side: 13, push: 34, kick: 6.5 }
export const feelOf = (data: MagnetsData) => data.feel ?? FIRST_FEEL
/** Quanto in fretta la pallina torna alla sua velocità di discesa, dopo un rimbalzo. */
const GRIP = 3.2
const WALL_BOUNCE = 0.6
/** Quanto sono grandi le cose, e fin dove spinge un magnete blu. */
export const SIZE: Record<Kind, number> = { fungo: 0.75, riccio: 0.6, blu: 0.55 }
export const PUSH_REACH = 2.9
/** Dopo un riccio la pallina per un attimo non perde altri cuori. */
export const SAFE_TICKS = 60
/** Se resta incastrata così a lungo, scivola via: niente la ferma più fino al prossimo anello. */
const STUCK_TICKS = 300

/** Quanto vale un anello: metà per esserci passati, metà per la precisione. */
export const HOOP_POINTS = 100
/** Da questa precisione in su è un centro. */
export const CENTRE = 0.8

/** Quanti ne stanno in un invio (10 KB). */
export const MAX_TURNS = 2_400
export const MAGNETS_LIMIT_MS = 600_000

/** La precisione: punti → percentuale. Si ritocca qui. */
export const MAGNETS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [400, 20],
  [1_100, 50],
  [4_500, 80],
  [11_000, 100],
]
export const magnetsAccuracy = (score: number) => curveAccuracy(MAGNETS_ACCURACY, score)

// ---------------------------------------------------------------- La discesa

export type Ball = {
  tick: number
  x: number
  y: number
  vx: number
  vy: number
  pull: Pull
  hearts: number
  /** Dove guarda la telecamera: segue la pallina senza scossoni. */
  eye: number
  /** Per ogni anello già superato, quanto si era al centro (da 0 a 1); -1 se mancato. */
  passed: number[]
  /** L'ultima cosa urtata, e quando; -1 mai. */
  hit: { thing: number; tick: number }
  /** Quando è stato perso l'ultimo cuore, e superato l'ultimo anello. */
  hurt: number
  since: number
}

export const startOf = (): Ball => ({
  tick: 0,
  x: WIDTH / 2,
  y: 0,
  vx: 0,
  vy: 0,
  pull: 0,
  hearts: HEARTS,
  eye: 0,
  passed: [],
  hit: { thing: -1, tick: -1 },
  hurt: -SAFE_TICKS,
  since: 0,
})

/** La forza di un magnete laterale a una certa distanza. */
export const forceAt = ({ pull, reach }: Feel, distance: number) => pull / (1 + (distance / reach) * (distance / reach))
const within = (n: number, most: number) => Math.max(-most, Math.min(most, n))

/** Uno scatto, con i magneti accesi o spenti. */
export function step(data: MagnetsData, b: Ball, pull: Pull): Ball {
  const fall = driftAt(data.speed, b.passed.length)
  const feel = feelOf(data)
  let ax = (pull & 2 ? forceAt(feel, WIDTH - b.x) : 0) - (pull & 1 ? forceAt(feel, b.x) : 0)
  if (ax * b.vx < 0) ax *= feel.turn
  let ay = (fall - b.vy) * GRIP
  const near: number[] = []
  const free = b.tick - b.since > STUCK_TICKS
  for (
    let i = free ? data.things.length : firstThing(data.things, b.y - PUSH_REACH);
    i < data.things.length && data.things[i]![2] < b.y + PUSH_REACH;
    i++
  )
    near.push(i)
  for (const i of near) {
    const [kind, tx, ty] = data.things[i]!
    if (kind !== 'blu') continue
    const [dx, dy] = [b.x - tx, b.y - ty]
    const far = Math.sqrt(dx * dx + dy * dy)
    if (far >= PUSH_REACH || far === 0) continue
    const force = feel.push * (1 - far / PUSH_REACH)
    ax += (dx / far) * force
    // In giù spinge meno: devia la pallina, non la ferma.
    ay += (dy / far) * force * 0.3
  }
  let vx = within((b.vx + ax * DT) * (1 - (pull ? feel.drag : feel.glide) * DT), feel.side)
  let vy = b.vy + ay * DT
  let x = b.x + vx * DT
  let y = b.y + vy * DT
  let { hearts, hit, hurt, passed, since } = b
  if (x < BALL || x > WIDTH - BALL) {
    x = x < BALL ? BALL : WIDTH - BALL
    vx = -vx * WALL_BOUNCE
  }
  for (const i of near) {
    const [kind, tx, ty] = data.things[i]!
    const [dx, dy] = [x - tx, y - ty]
    const far = Math.sqrt(dx * dx + dy * dy)
    const touch = SIZE[kind] + BALL
    if (far >= touch) continue
    const [nx, ny] = far === 0 ? [1, 0] : [dx / far, dy / far]
    x = Math.max(BALL, Math.min(WIDTH - BALL, tx + nx * touch))
    y = ty + ny * touch
    const into = vx * nx + vy * ny
    // Il fungo dà una spinta sua; contro il resto si rimbalza piano.
    const out = Math.max(kind === 'fungo' ? feel.kick : 3, kind === 'fungo' ? -into : -into * 0.5)
    vx = within(vx + (out - into) * nx, feel.side)
    vy += (out - into) * ny
    hit = { thing: i, tick: b.tick + 1 }
    if (kind === 'riccio' && b.tick - hurt >= SAFE_TICKS) {
      hearts--
      hurt = b.tick + 1
    }
  }
  const hoop = data.hoops[passed.length]
  if (hoop && y >= hoop[1]) {
    // Dov'era la pallina mentre passava alla sua altezza.
    const at = y > b.y ? b.x + ((x - b.x) * (hoop[1] - b.y)) / (y - b.y) : x
    const off = Math.abs(at - hoop[0]) / hoop[2]
    passed = [...passed, off <= 1 ? 1 - off : -1]
    since = b.tick + 1
    if (off > 1) {
      hearts--
      hurt = b.tick + 1
    }
  }
  const eye = b.eye + (fall + (y - b.eye) * 5) * DT
  return { tick: b.tick + 1, x, y, vx, vy, pull, hearts: Math.max(0, hearts), eye, passed, hit, hurt, since }
}

/** La prima cosa da y in giù (sono in ordine). */
export function firstThing(things: readonly Thing[], y: number) {
  let [low, high] = [0, things.length]
  while (low < high) {
    const mid = (low + high) >> 1
    if (things[mid]![2] < y) low = mid + 1
    else high = mid
  }
  return low
}

export const landed = (data: MagnetsData, b: Ball) => b.hearts <= 0 || b.passed.length >= data.hoops.length || b.tick >= LAST_TICK
const LAST_TICK = Math.floor(MAGNETS_LIMIT_MS / TICK_MS) - 120

export const hoopPoints = (accuracy: number) => (accuracy < 0 ? 0 : Math.round((HOOP_POINTS / 2) * (1 + accuracy)))
export const pointsOf = (b: Ball) => b.passed.reduce((sum, a) => sum + hoopPoints(a), 0)
export const ringsOf = (b: Ball) => b.passed.filter((a) => a >= 0).length
export const centresOf = (b: Ball) => b.passed.filter((a) => a >= CENTRE).length

/** La discesa intera, scatto per scatto, finché ci sono cuori; each vede ogni momento. Dà l'ultimo. */
export function roll(data: MagnetsData, { turns }: MagnetsMove, each?: (b: Ball) => void): Ball {
  let b = startOf()
  each?.(b)
  let next = 0
  let last = 0
  let pull: Pull = 0
  while (!landed(data, b)) {
    while (next < turns.length && b.tick >= last + (turns[next]! >> 2)) {
      last += turns[next]! >> 2
      pull = (turns[next]! & 3) as Pull
      next++
    }
    b = step(data, b, pull)
    each?.(b)
  }
  return b
}

/** I punti; a parità, chi ha fatto più centri. null se i tocchi non tornano. */
export function countMagnets(data: MagnetsData, move: MagnetsMove) {
  let pull = 0
  for (const [i, turn] of move.turns.entries()) {
    // Ogni cambio cambia davvero qualcosa, e non due volte nello stesso scatto.
    if ((turn & 3) === pull || (i > 0 && turn < 4)) return null
    pull = turn & 3
  }
  const end = roll(data, move)
  return { score: pointsOf(end), tiebreak: centresOf(end) }
}

export const magnetsMoveSchema = z.strictObject({
  turns: z.array(z.number().int().min(0).max(160_000)).max(MAX_TURNS),
})

/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export const acceptableMagnets = (data: MagnetsData, move: MagnetsMove, elapsedMs: number) =>
  countMagnets(data, move) !== null && roll(data, move).tick * TICK_MS <= elapsedMs + 300

// ---------------------------------------------------------------- Chi gioca da solo

type Random = () => number
export type Hand = {
  /** Ogni quanti scatti decide, e quanto in ritardo vede. */
  every: number
  late: number
  /** Di quanto sbaglia la mira, in metri. */
  shake: number
}
const STEADY: Hand = { every: 3, late: 0, shake: 0 }

/** Dove conviene stare a una certa altezza: sulla linea fra un anello e il prossimo, che è sempre libera. */
export function pathAt({ hoops }: Pick<MagnetsData, 'hoops'>, y: number, next: number) {
  const to = hoops[Math.min(next, hoops.length - 1)]!
  const from = next > 0 ? hoops[next - 1]! : [WIDTH / 2, 0]
  const t = Math.max(0, Math.min(1, (y - from[1]!) / (to[1] - from[1]!)))
  return from[0]! + (to[0] - from[0]!) * t
}

/** Una partita di qualcuno che segue gli anelli; dopo rings anelli molla tutto. Serve per le prove. */
export function playMagnets(data: MagnetsData, rings = Infinity, hand: Hand = STEADY, random: Random = Math.random): MagnetsMove {
  const turns: number[] = []
  let b = startOf()
  const seen = [b]
  let pull: Pull = 0
  let last = 0
  let error = 0
  while (!landed(data, b)) {
    let want: Pull = pull
    if (b.passed.length >= rings) want = 0
    else if (b.tick % hand.every === 0) {
      const eye = seen[Math.max(0, seen.length - 1 - hand.late)]!
      if (b.tick % 30 === 0) error = (random() - 0.5) * 2 * hand.shake
      const ahead = 0.12 + hand.late / 60
      const goal = pathAt(data, eye.y + eye.vy * ahead, b.passed.length) + error
      const off = goal - (eye.x + eye.vx * ahead)
      want = Math.abs(off) < 0.12 + hand.shake * 0.1 ? 0 : off < 0 ? 1 : 2
    }
    if (want !== pull && turns.length < MAX_TURNS && (b.tick > last || !turns.length)) {
      turns.push((b.tick - last) * 4 + want)
      last = b.tick
      pull = want
    }
    b = step(data, b, pull)
    if (seen.push(b) > 60) seen.shift()
  }
  return { turns }
}

// ---------------------------------------------------------------- La macchina del giorno

/** Da quale anello in poi si incontra ogni cosa. */
const DEBUT: Record<Kind, number> = { fungo: 1, blu: 3, riccio: 5 }
/** Quanto spazio resta fra la linea buona e una cosa. */
const ROOM: Record<Kind, [least: number, most: number]> = { fungo: [1.7, 3.4], blu: [1.9, 3], riccio: [1.7, 2.8] }
const round2 = (n: number) => Math.round(n * 100) / 100 + 0

export function generateMagnetsData(random: Random = Math.random): MagnetsData {
  const hoops: Hoop[] = []
  const things: Thing[] = []
  let [x, y] = [WIDTH / 2, 4]
  for (let n = 0; n < RINGS; n++) {
    const half = driftAt(FLOW.hoop, n)
    const from = [x, y] as const
    // Il tempo fra un anello e l'altro cala piano; lo spostamento cresce.
    const seconds = 0.9 + (0.45 * 35) / (n + 35)
    y += driftAt(FLOW.speed, n) * seconds
    const most = 3.3 + (2.6 * n) / (n + 24)
    // Mai in fila: per ogni anello bisogna spostarsi.
    const jump = most * (0.6 + 0.4 * random())
    const [low, high] = [half + 0.35, WIDTH - half - 0.35]
    const right = random() * (high - low) < high - x
    const wish = x + (right ? jump : -jump)
    // Se di là non ci sta, si va dall'altra parte.
    x = wish < low || wish > high ? Math.max(low, Math.min(high, x - (right ? jump : -jump))) : wish
    hoops.push([round2(x), round2(y), round2(half)])
    const kinds = (Object.keys(DEBUT) as Kind[]).filter((kind) => n >= DEBUT[kind])
    const count = kinds.length === 0 ? 0 : random() < 0.6 + (0.4 * n) / (n + 12) ? (n > 8 && random() < 0.35 ? 2 : 1) : 0
    const side = random() < 0.5 ? -1 : 1
    for (let k = 0; k < count; k++) {
      const kind = n === DEBUT.blu ? 'blu' : n === DEBUT.riccio ? 'riccio' : kinds[Math.floor(random() * kinds.length)]!
      const t = count === 2 ? 0.34 + 0.3 * k : 0.38 + 0.22 * random()
      const middle = from[0] + (x - from[0]) * t
      const [least, wide] = ROOM[kind]
      const away = least + (wide - least) * random()
      const fits = [side, -side].map((s) => (k ? -s : s)).map((s) => middle + s * away)
      const spot = fits.find((at) => at > SIZE[kind] && at < WIDTH - SIZE[kind])
      if (spot !== undefined) things.push([kind, round2(spot), round2(from[1] + (y - from[1]) * t)])
    }
  }
  return { hoops, things, speed: FLOW.speed, feel: FEEL }
}

export const sampleMagnetsMoves = (data: MagnetsData): MagnetsMove[] => [
  playMagnets(data),
  ...[60, 25, 8].map((rings) => playMagnets(data, rings)),
  { turns: [] },
]
