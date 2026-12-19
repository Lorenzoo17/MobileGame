import { z } from 'zod'
import { curveAccuracy, shrink, type AccuracyCurve } from './endless.ts'

/*
 * Tennis in fiera: si trascina il proprio giocatore e, quando è abbastanza vicino, rimanda la pallina da solo.
 * Senza fine: le palline del giorno sono le stesse per tutti, sempre più veloci e lontane; alla prima persa è finita.
 * Ogni colpo dell'avversario ha il suo momento fisso dall'inizio della partita: chi la prende prima la rimanda con un
 * tiro più lento, e il colpo dopo arriva comunque quando deve. Così il server può rifare la partita.
 *
 * Il campo: x va da sinistra a destra, y dall'avversario (meno) a chi gioca (più), la rete è a y = 0, z è l'altezza.
 * Le misure sono in passi: il giocatore è largo circa un passo.
 */

export type Spot = [x: number, y: number]
export type Ball = { x: number; y: number; z: number }
/** Un colpo dell'avversario: quando (dall'inizio, in ms), da dove, dove rimbalza e dopo quanto. */
export type Shot = { at: number; from: Spot; to: Spot; fly: number }
export type TennisData = { shots: Shot[] }
/** Un momento della partita e dov'era il giocatore, in centesimi di passo. */
export type Touch = [ms: number, x: number, y: number]
/** Le palline prese, in ordine, e il punto in cui si è arrivati più vicini a quella persa. */
export type TennisMove = { hits: Touch[]; miss: Touch | null }

export const HALF_WIDTH = 3.2
export const HALF_LENGTH = 5.6
/** Fin dove si può spostare il giocatore: non attaccato alla rete, e un po' dietro la riga di fondo. */
export const ROOM = { x: 3.6, near: 1.5, far: 6.5 }
export const START: Spot = [0, 4.4]
/** Quanto corre il giocatore, in passi al secondo, anche se il dito va più in fretta. */
export const RUN = 9
/** A quanti passi dalla pallina il giocatore la prende, e fino a che altezza. */
export const REACH = 1
export const REACH_HEIGHT = 1.7
export const BALL_RADIUS = 0.46
export const NET_HEIGHT = 0.95
/** Da che altezza parte la pallina colpita dall'avversario. */
export const HIT_HEIGHT = 1

/** Il primo colpo arriva dopo un attimo, per guardare il campo. */
export const FIRST_AT = 2_200
/** Più palline di quante se ne possano prendere. */
export const SHOTS = 160

/** La precisione: palline prese → percentuale. Si ritocca qui. */
export const TENNIS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [5, 20],
  [15, 50],
  [30, 80],
  [50, 100],
]
export const tennisAccuracy = (score: number) => curveAccuracy(TENNIS_ACCURACY, score)

// ---------------------------------------------------------------- La pallina

const GRAVITY = 10
/** Nei tiri lenti la pallina non sale più di così sopra la linea fra partenza e arrivo. */
const MAX_LOB = 2.8
/** Quanta velocità resta dopo il rimbalzo, in alto e in avanti. */
const BOUNCE = 0.62
const SKID = 0.55

/**
 * La gravità di un volo: quella di sempre, ma un po' più forte nei tiri veloci, che se no non passerebbero la rete,
 * e più debole in quelli lunghissimi, che se no andrebbero in cielo.
 */
function pullOf(z0: number, z1: number, seconds: number, net: number) {
  const usual = Math.min(GRAVITY, (8 * MAX_LOB) / seconds ** 2)
  if (net <= 0 || net >= 1) return usual
  const line = z0 + (z1 - z0) * net
  const needed = (2 * (NET_HEIGHT + BALL_RADIUS + 0.15 - line)) / (net * (1 - net) * seconds ** 2)
  return Math.max(usual, needed)
}

/** Una parabola fra due punti, percorsa in seconds; s è il tempo passato. */
function arc(from: Ball, to: Ball, seconds: number, s: number): Ball {
  const t = s / seconds
  const net = from.y === to.y ? 0 : from.y / (from.y - to.y)
  const pull = pullOf(from.z, to.z, seconds, net)
  return {
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    z: from.z + (to.z - from.z) * t + (pull / 2) * s * (seconds - s),
  }
}

/** Il rimbalzo di un colpo: quanto dura, quanto in alto va e quanto avanza ancora. */
function bounceOf({ from, to, fly }: Shot) {
  const s = fly / 1000
  const net = from[1] / (from[1] - to[1])
  const pull = pullOf(HIT_HEIGHT, BALL_RADIUS, s, net)
  const impact = (pull * s) / 2 - (BALL_RADIUS - HIT_HEIGHT) / s
  const seconds = (2 * BOUNCE * impact) / pull
  const go = (SKID * seconds) / s
  return { seconds, pull, dx: (to[0] - from[0]) * go, dy: (to[1] - from[1]) * go }
}

/** Dopo quanti ms dal colpo la pallina tocca terra la seconda volta: lì è persa. */
export const lifeOf = (shot: Shot) => Math.round(shot.fly + bounceOf(shot).seconds * 1000)

/** Un colpo dell'avversario dopo ms: vola, rimbalza, e se nessuno la prende fa altri rimbalzi e rotola via. */
export function incoming(shot: Shot, ms: number): Ball {
  const from = { x: shot.from[0], y: shot.from[1], z: HIT_HEIGHT }
  const to = { x: shot.to[0], y: shot.to[1], z: BALL_RADIUS }
  if (ms <= shot.fly) return arc(from, to, shot.fly / 1000, Math.max(0, ms) / 1000)
  const { seconds, pull, dx, dy } = bounceOf(shot)
  let s = (ms - shot.fly) / 1000
  const go = s / seconds
  let length = seconds
  while (s > length && length > 0.08) {
    s -= length
    length *= 0.6
  }
  const up = s > length ? 0 : (pull / 2) * s * (length - s)
  return { x: to.x + dx * go, y: to.y + dy * go, z: BALL_RADIUS + up }
}

/** Il tiro di chi gioca: da dove l'ha presa fino a dove l'avversario colpirà la prossima. */
export function returned(hit: Ball, hitAt: number, next: Shot, ms: number): Ball {
  return arc(hit, { x: next.from[0], y: next.from[1], z: HIT_HEIGHT }, (next.at - hitAt) / 1000, (ms - hitAt) / 1000)
}

/** Quanto manca dal giocatore alla pallina; null se adesso non si può prendere (troppo alta, di là, già persa). */
export function gapAt(shot: Shot, at: number, [x, y]: Spot): number | null {
  const ms = at - shot.at
  if (ms < 0 || ms > lifeOf(shot)) return null
  const ball = incoming(shot, ms)
  if (ball.y < 0.6 || ball.z > REACH_HEIGHT) return null
  return Math.hypot(ball.x - x, ball.y - y)
}

// ---------------------------------------------------------------- Le palline del giorno

type Random = () => number
/** Due decimali; il + 0 toglie lo zero con il meno, che in JSON non sopravvive. */
const round2 = (n: number) => Math.round(n * 100) / 100 + 0
const between = (random: Random, a: number, b: number) => a + (b - a) * random()

/** Quanto è difficile la pallina numero n (da 0): sempre più veloce, più larga, e con meno respiro fra una e l'altra. */
export function pace(n: number) {
  return {
    fly: shrink(1_200, 0.97, n, 250),
    rest: shrink(760, 0.972, n, 260),
    wide: Math.min(3, 1 + 0.12 * n),
    /** Dalla decima, ogni tanto una smorzata: cade subito dopo la rete. */
    drops: n >= 9 ? 0.16 : 0,
  }
}

export function generateTennisData(random: Random = Math.random): TennisData {
  const shots: Shot[] = []
  let at = FIRST_AT
  let from: Spot = [0, -4.6]
  let last = 0
  for (let n = 0; n < SHOTS; n++) {
    const { fly, rest, wide, drops } = pace(n)
    const drop = random() < drops
    // Mai due volte quasi nello stesso posto: ci si deve sempre muovere, almeno un po'.
    let x = between(random, -wide, wide)
    if (Math.abs(x - last) < wide * 0.5) x = last > 0 ? between(random, -wide, last - wide * 0.5) : between(random, last + wide * 0.5, wide)
    last = x
    const y = drop ? between(random, 1.6, 2.2) : between(random, Math.max(2.6, 3.5 - 0.05 * n), Math.min(5, 4 + 0.05 * n))
    const shot: Shot = { at, from, to: [round2(x), round2(y)], fly: Math.round(drop ? fly * 1.1 : fly) }
    shots.push(shot)
    at += lifeOf(shot) + Math.round(rest)
    const side = Math.min(2.4, 0.8 + 0.08 * n)
    from = [round2(between(random, -side, side)), round2(between(random, -5.1, -4))]
  }
  return { shots }
}

/** La partita finisce comunque dopo l'ultima pallina. */
export const tennisLimitMs = ({ shots }: TennisData) => {
  const last = shots.at(-1)!
  return last.at + lifeOf(last) + 2_000
}

// ---------------------------------------------------------------- La partita rifatta dal server

const spotOf = ([, x, y]: Touch): Spot => [x / 100, y / 100]
export const touch = (ms: number, [x, y]: Spot): Touch => [Math.round(ms), Math.round(x * 100) + 0, Math.round(y * 100) + 0]

/**
 * I punti sono le palline prese; a parità, chi è arrivato più vicino a quella persa.
 * null se qualcosa non torna: una pallina presa da troppo lontano, fuori tempo, o correndo più di quanto si possa.
 */
export function countTennis({ shots }: TennisData, { hits, miss }: TennisMove) {
  if (hits.length > shots.length) return null
  let before: Touch = touch(0, START)
  const follows = (next: Touch) => {
    const [a, b] = [spotOf(before), spotOf(next)]
    const ms = next[0] - before[0]
    return ms >= 0 && Math.hypot(a[0] - b[0], a[1] - b[1]) <= (RUN * ms) / 1000 + 0.05
  }
  for (const [n, hit] of hits.entries()) {
    const gap = gapAt(shots[n]!, hit[0], spotOf(hit))
    if (gap === null || gap > REACH + 0.05 || !follows(hit)) return null
    before = hit
  }
  if (!miss) return { score: hits.length, tiebreak: 0 }
  const shot = shots[hits.length]
  const gap = shot ? gapAt(shot, miss[0], spotOf(miss)) : null
  if (gap === null || !follows(miss)) return null
  return { score: hits.length, tiebreak: Math.max(0, Math.round(1_000 - gap * 100)) }
}

const touchSchema = z.tuple([
  z.number().int().min(0).max(1_000_000),
  z
    .number()
    .int()
    .min(Math.round(-ROOM.x * 100))
    .max(Math.round(ROOM.x * 100)),
  z
    .number()
    .int()
    .min(Math.round(ROOM.near * 100))
    .max(Math.round(ROOM.far * 100)),
])
export const tennisMoveSchema = z.strictObject({ hits: z.array(touchSchema).max(SHOTS), miss: touchSchema.nullable() })

/** Non si può aver preso una pallina che non è ancora partita: il tempo lo conta il server. */
export const acceptableTennis = (data: TennisData, move: TennisMove, elapsedMs: number) =>
  Math.max(0, move.hits.at(-1)?.[0] ?? 0, move.miss?.[0] ?? 0) <= elapsedMs + 300 && countTennis(data, move) !== null

export const clampSpot = ([x, y]: Spot): Spot => [Math.max(-ROOM.x, Math.min(ROOM.x, x)), Math.max(ROOM.near, Math.min(ROOM.far, y))]

/** Una partita giocata bene per un certo numero di palline; quella dopo si guarda passare da fermi. */
export function playTennis(data: TennisData, balls: number): TennisMove {
  const hits: Touch[] = []
  let before: Touch = touch(0, START)
  const next = (shot: Shot, still: boolean): Touch | null => {
    for (let at = shot.at; at <= shot.at + lifeOf(shot); at += 10) {
      const ball = incoming(shot, at - shot.at)
      const spot = still ? spotOf(before) : clampSpot([ball.x, ball.y])
      const gap = gapAt(shot, at, spot)
      const run = Math.hypot(spot[0] - before[1] / 100, spot[1] - before[2] / 100)
      if (gap !== null && (still || (gap <= REACH && run <= (RUN * (at - before[0])) / 1000))) return touch(at, spot)
    }
    return null
  }
  for (const shot of data.shots.slice(0, balls)) {
    const hit = next(shot, false)
    if (!hit) break
    hits.push(hit)
    before = hit
  }
  const missed = data.shots[hits.length]
  return { hits, miss: missed ? next(missed, true) : null }
}

export const sampleTennisMoves = (data: TennisData): TennisMove[] => [
  ...[40, 12, 3, 1, 0].map((n) => playTennis(data, n)),
  { hits: [], miss: null },
]
