import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Equilibrio precario: si cammina da soli su una corda sopra il luna park, con l'asta in mano. Toccando a sinistra o a
 * destra ci si spinge da quella parte; il vento, le cose che si posano sull'asta e la corda che oscilla fanno il resto.
 * Chi si inclina troppo cade nella rete, ed è finita. Fra una corda e l'altra c'è una torre, dove ci si raddrizza.
 *
 * Il tempo va a scatti uguali (TICK_MS), con conti esatti: con gli stessi tocchi la camminata viene identica sul telefono
 * e sul server. Le distanze sono in metri, le inclinazioni in radianti: negative a sinistra, positive a destra.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const DT = 1 / TICKS_PER_SECOND

/** Quanto è lungo il percorso: molto più di quanto si riesca a fare. */
export const LENGTH = 1_200
/** Quanto è lunga una torre, da dove si sale a dove si scende. */
export const TOWER = 5

/** Una corda: da..a, quanto oscilla, in quanti scatti va e torna, e da che punto parte (0–1). */
export type Rope = [from: number, to: number, sway: number, period: number, phase: number]
/** Una raffica: da..a, e quanto spinge (negativa verso sinistra). */
export type Gust = [from: number, to: number, force: number]
/** Cosa si posa sull'asta: da..a, su che lato, cosa, e quanto tira giù quel lato (i palloncini tirano su: è negativo). */
export type Load = [from: number, to: number, side: -1 | 1, kind: LoadKind, weight: number]
export const LOAD_KINDS = ['uccellino', 'gattino', 'palloncini'] as const
export type LoadKind = (typeof LOAD_KINDS)[number]
export type BalanceData = { ropes: Rope[]; gusts: Gust[]; loads: Load[] }

/** Il comando: 0 si lascia, 1 si tiene premuto a sinistra, 2 a destra, 3 si cambia passo. */
export type Command = 0 | 1 | 2 | 3
/** Quello che si è toccato: per ogni comando, gli scatti dopo quello prima × 4 + il comando. */
export type BalanceMove = { presses: number[] }

/** Quanto in fretta si cade una volta storti; di corsa tutto pesa di più. */
const TIP = 2.5
const HASTE = 2.2
/** Quanto si frena da soli il dondolio. */
const DRAG = 0.9
/** Il colpetto di un tocco, e la spinta di chi tiene premuto. */
const [KICK, PUSH] = [0.38, 3.1]
/** Oltre questa inclinazione si cade. */
export const FALL = 0.95
/** Fin qui si è dritti: i metri valgono il doppio. */
export const STEADY = 0.17
/** Metri al secondo. */
export const SPEED = { walk: 2.3, run: 4 }
/** Quanto valgono di più i metri fatti di corsa. */
export const RUN_BONUS = 2
export const STEADY_BONUS = 2

export const MAX_PRESSES = 1_900
export const BALANCE_LIMIT_MS = 600_000

/** La precisione: punti → percentuale. Si ritocca qui. */
export const BALANCE_ACCURACY: AccuracyCurve = [
  [0, 0],
  [60, 20],
  [250, 50],
  [550, 75],
  [1_500, 100],
]
export const balanceAccuracy = (score: number) => curveAccuracy(BALANCE_ACCURACY, score)

/** Un'onda morbida fra -1 e 1, fatta solo di conti esatti: viene uguale su ogni telefono. */
export function wave(turns: number) {
  const t = turns - Math.floor(turns)
  const u = t < 0.5 ? t * 4 - 1 : 3 - t * 4
  return (u * (3 - u * u)) / 2
}

// ---------------------------------------------------------------- La camminata

export type World = {
  tick: number
  x: number
  /** L'inclinazione, e quanto in fretta cambia. */
  lean: number
  spin: number
  hold: 0 | 1 | 2
  running: boolean
  /** I punti, con i decimali. */
  points: number
  over: 'rete' | 'arrivo' | null
}
export const begin = (): World => ({ tick: 0, x: 0, lean: 0, spin: 0, hold: 0, running: false, points: 0, over: null })
export const pointsOf = (w: World) => Math.floor(w.points)

/** Il numero della corda dove ci si trova; -1 sulle torri. */
export const ropeAt = ({ ropes }: BalanceData, x: number) => ropes.findIndex(([a, b]) => x >= a && x < b)
/** Le prime corde perdonano, poi si cade sempre più in fretta. */
const easeOf = (n: number) => 1.2 - 0.75 / (1 + 0.4 * n)
/** Quanto oscilla la corda in un punto, a un certo scatto: in mezzo di più che vicino alle torri. */
export function swayAt([from, to, sway, period, phase]: Rope, x: number, tick: number) {
  const p = (x - from) / (to - from)
  return sway * (0.35 + 2.6 * p * (1 - p)) * wave(tick / period + phase)
}
/** Quanto spinge il vento: cresce e cala dolcemente. */
export function windAt({ gusts }: BalanceData, x: number) {
  for (const [from, to, force] of gusts) {
    if (x < from || x >= to) continue
    const p = (x - from) / (to - from)
    return force * Math.min(1, 5 * p, 5 * (1 - p))
  }
  return 0
}
export const loadsAt = ({ loads }: BalanceData, x: number) => loads.filter(([from, to]) => x >= from && x < to)
/** Per quanto si moltiplicano i metri adesso. */
export const bonusOf = (data: BalanceData, w: World) =>
  ropeAt(data, w.x) < 0 ? 1 : (w.running ? RUN_BONUS : 1) * (Math.abs(w.lean) <= STEADY ? STEADY_BONUS : 1)

/** Uno scatto: cambia w. command: quello che si fa adesso, o null. */
export function step(data: BalanceData, w: World, command: Command | null = null) {
  w.tick++
  const rope = ropeAt(data, w.x)
  if (command === 3) w.running = !w.running
  else if (command !== null) {
    w.hold = command
    if (command && rope >= 0) w.spin += command === 1 ? -KICK : KICK
  }
  if (rope < 0) {
    // Sulla torre ci si raddrizza da soli.
    w.lean *= 0.86
    w.spin = 0
  } else {
    const a = w.lean
    let pull = TIP * easeOf(rope) * (a - (a * a * a) / 6)
    pull += swayAt(data.ropes[rope]!, w.x, w.tick) + windAt(data, w.x)
    for (const [, , side, , weight] of loadsAt(data, w.x)) pull += side * weight
    if (w.running) pull *= HASTE
    if (w.hold) pull += w.hold === 1 ? -PUSH : PUSH
    w.spin += (pull - DRAG * w.spin) * DT
    w.lean += w.spin * DT
    if (Math.abs(w.lean) >= FALL) {
      w.over = 'rete'
      return
    }
  }
  const metres = (w.running ? SPEED.run : SPEED.walk) * DT
  w.points += metres * bonusOf(data, w)
  w.x += metres
  if (w.x >= LENGTH) w.over = 'arrivo'
}

/** La camminata intera, fino alla caduta; each vede il mondo dopo ogni scatto. null se i tocchi non tornano. */
export function walk(data: BalanceData, { presses }: BalanceMove, each?: (w: World) => void) {
  if (presses.some((p, i) => i > 0 && p < 4)) return null
  const w = begin()
  let next = 0
  let at = presses.length ? presses[0]! >> 2 : Infinity
  while (!w.over) {
    let command: Command | null = null
    if (w.tick === at) {
      command = (presses[next]! & 3) as Command
      next++
      at = next < presses.length ? at + (presses[next]! >> 2) : Infinity
    }
    step(data, w, command)
    each?.(w)
  }
  return next < presses.length ? null : w
}
export function countBalance(data: BalanceData, move: BalanceMove) {
  const end = walk(data, move)
  return end && { score: pointsOf(end), tiebreak: Math.floor((end.points % 1) * 100) }
}
export const balanceMoveSchema = z.strictObject({
  presses: z.array(z.number().int().min(0).max(160_000)).max(MAX_PRESSES),
})
/** Il tempo lo conta il server: nessuno può essere già arrivato fin lì se non è ancora passato. */
export function acceptableBalance(data: BalanceData, move: BalanceMove, elapsedMs: number) {
  const end = walk(data, move)
  return !!end && end.tick * TICK_MS <= elapsedMs + 300
}

// ---------------------------------------------------------------- Il percorso del giorno

type Random = () => number
const round2 = (n: number) => Math.round(n * 100) / 100 + 0
const between = (random: Random, a: number, b: number) => a + (b - a) * random()

/** Quanto è difficile la corda numero n (0 la prima): da 0 verso 1. */
const hardness = (n: number) => 1 - 1 / (1 + n * 0.45)
export function generateBalanceData(random: Random = Math.random): BalanceData {
  const data: BalanceData = { ropes: [], gusts: [], loads: [] }
  let x = TOWER
  let side: -1 | 1 = random() < 0.5 ? -1 : 1
  let turn = Math.floor(random() * LOAD_KINDS.length)
  for (let n = 0; x < LENGTH; n++) {
    const d = hardness(n)
    const long = n === 0 ? 34 : between(random, 40, 50) + 14 * d
    const to = x + long
    data.ropes.push([round2(x), round2(to), round2(0.24 + 1.6 * d), Math.round(between(random, 170, 215) - 60 * d), round2(random())])
    // Raffiche e cose sull'asta, una dopo l'altra e poi, più avanti, anche insieme.
    let at = x + (n === 0 ? 12 : 7)
    let windy = n === 0 || random() < 0.5
    while (at < to - 7) {
      if (random() < 0.75) side = side === 1 ? -1 : 1
      const span = windy ? between(random, 3.4, 5) : between(random, 8, 12)
      const end = Math.min(to - 2, at + span)
      if (windy) data.gusts.push([round2(at), round2(end), round2(side * (between(random, 0.6, 0.85) + 1.1 * d))])
      else {
        const kind = LOAD_KINDS[turn++ % LOAD_KINDS.length]!
        const heavy = round2(between(random, 0.36, 0.48) + 0.6 * d)
        data.loads.push([round2(at), round2(end), side, kind, kind === 'palloncini' ? -heavy : heavy])
      }
      at = (windy ? end : at + span * (1 - 0.5 * d)) + between(random, 3, 5) * (1.15 - 0.7 * d)
      windy = !windy
    }
    x = to + TOWER
  }
  return data
}

/** Una camminata fatta bene fino a metres; poi non si tocca più. running: da quando si corre, in metri. */
export function playBalance(data: BalanceData, metres = 300, running = Infinity): BalanceMove {
  const w = begin()
  const presses: number[] = []
  let last = 0
  let toggled = false
  while (!w.over && presses.length < MAX_PRESSES - 1) {
    let command: Command | null = null
    if (!toggled && w.x >= running) {
      command = 3
      toggled = true
    } else if (w.tick % 5 === 0) {
      const heading = w.x < metres ? w.lean + w.spin * 0.45 : 0
      const want = w.x < metres && ropeAt(data, w.x) >= 0 && Math.abs(heading) > 0.07 ? (heading > 0 ? 1 : 2) : 0
      if (want !== w.hold) command = want
    }
    if (command !== null) {
      presses.push((w.tick - last) * 4 + command)
      last = w.tick
    }
    step(data, w, command)
  }
  return { presses }
}
export const sampleBalanceMoves = (data: BalanceData): BalanceMove[] => [
  playBalance(data, 260),
  playBalance(data, 120, 60),
  playBalance(data, 45),
  { presses: [] },
]
