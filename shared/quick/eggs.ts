import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, clamp, ease, seconds, TICK_MS, whole, type QuickRules } from './common.ts'

/*
 * Uova al volo: cinque galline sul trespolo fanno cadere le uova, e il cestino in basso le prende. Le bianche valgono 1,
 * quelle a molla 2 (rimbalzano a terra e cambiano strada), le dorate 3. Un uovo buono perso, o uno marcio nel cestino,
 * costa una vita. Il campo è largo 100 e alto TALL.
 */

export const TALL = 124
/** Da dove cadono, il bordo del cestino, il prato. */
export const NEST = 16
export const RIM = 101
export const GROUND = 117
export const NESTS = [12, 31, 50, 69, 88]
/** Quanto prende il cestino, da una parte e dall'altra del suo centro. */
export const REACH = 11.5
export const LIVES = 3
export const EGG_TICKS = seconds(100)
const EGGS = 230
const FIRST = 80
/** Ogni quanti scatti si legge il dito. */
export const EGG_READ = 4
/** Quanto prima si vede quale gallina sta per fare l'uovo. */
export const TELL = 26
/** Quanti salti fa quello a molla. */
const HOPS = 2

const SPEED = 0.25
const PULL = 0.0122
const paceOf = (n: number) => ease(0.85, 1.75, 28, n)
const gapOf = (n: number) => Math.round(ease(78, 25, 26, n))
/** Quando cade ognuno. */
export const DROPS = Array.from({ length: EGGS }, () => 0)
for (let n = 0, at = FIRST; n < EGGS; at += gapOf(n++)) DROPS[n] = at

export type EggKind = 0 | 1 | 2 | 3
export const [WHITE, GOLD, ROTTEN, SPRING] = [0, 1, 2, 3] as const
export const WORTH: Record<EggKind, number> = { [WHITE]: 1, [GOLD]: 3, [ROTTEN]: 0, [SPRING]: 2 }
export const EGGS_ACCURACY: AccuracyCurve = [
  [0, 0],
  [8, 10],
  [35, 45],
  [75, 80],
  [130, 100],
]

/** nest: quale gallina; hops: dove va quello a molla a ogni salto, da -100 a 100. */
export type EggsData = { eggs: { nest: number; kind: EggKind; hops?: number[] }[] }
/** Dov'è il dito a ogni lettura, in centesimi della larghezza, come differenza dalla lettura prima. */
export type EggsMove = { slide: number[] }

export type Egg = { n: number; kind: EggKind; x: number; y: number; vx: number; vy: number; pull: number; hops: number }
export type Eggs = {
  tick: number
  next: number
  basket: number
  falling: Egg[]
  points: number
  caught: number
  lives: number
  over: boolean
}
export const beginEggs = (): Eggs => ({ tick: 0, next: 0, basket: 50, falling: [], points: 0, caught: 0, lives: LIVES, over: false })
export const basketAt = (at: number) => Math.round(clamp(at, 10, 90))

export type EggNews = { what: 'preso' | 'rotto' | 'marcio' | 'salto' | 'svanito'; egg: Egg }
/** Un sessantesimo di secondo; target: dove vuole stare il cestino. */
export function stepEggs({ eggs }: EggsData, w: Eggs, target: number): EggNews[] {
  if (w.over) return []
  w.tick++
  w.basket += (target - w.basket) * 0.4
  while (w.next < eggs.length && w.tick >= DROPS[w.next]!) {
    const { nest, kind } = eggs[w.next]!
    // Quello a molla cade più svelto: è dopo il salto che si prende bene.
    const pace = paceOf(w.next) * (kind === SPRING ? 1.45 : kind === GOLD ? 1.15 : 1)
    w.falling.push({ n: w.next++, kind, x: NESTS[nest]!, y: NEST, vx: 0, vy: SPEED * pace, pull: PULL * pace * pace, hops: 0 })
  }
  const news: EggNews[] = []
  const lose = () => {
    if (--w.lives <= 0) w.over = true
  }
  w.falling = w.falling.filter((egg) => {
    const before = egg.y
    egg.vy += egg.pull
    egg.y += egg.vy
    egg.x += egg.vx
    if (egg.x < 7 || egg.x > 93) {
      egg.vx = -egg.vx
      egg.x = clamp(egg.x, 7, 93)
    }
    if (before < RIM && egg.y >= RIM && Math.abs(egg.x - w.basket) <= REACH) {
      const bad = egg.kind === ROTTEN
      news.push({ what: bad ? 'marcio' : 'preso', egg })
      if (bad) lose()
      else {
        w.points += WORTH[egg.kind]
        w.caught++
      }
      return false
    }
    if (egg.y < GROUND) return true
    if (egg.kind === SPRING && egg.hops < HOPS) {
      const pace = paceOf(egg.n)
      egg.y = GROUND
      egg.pull = PULL * 1.7 * pace * pace
      egg.vy = -(egg.hops ? 1.12 : 1.36) * pace
      egg.vx = (eggs[egg.n]!.hops![egg.hops]! / 100) * 0.5 * pace
      egg.hops++
      news.push({ what: 'salto', egg })
      return true
    }
    news.push({ what: egg.kind === ROTTEN ? 'svanito' : 'rotto', egg })
    if (egg.kind !== ROTTEN) lose()
    return false
  })
  if (w.tick >= EGG_TICKS) w.over = true
  return news
}

export function playEggs(data: EggsData, { slide }: EggsMove, watch?: (news: EggNews[], w: Eggs) => void): Eggs | null {
  const w = beginEggs()
  let target = 50
  const step = () => {
    const news = stepEggs(data, w, target)
    watch?.(news, w)
  }
  for (const by of slide) {
    if (w.over) return null
    target += by
    if (target < 10 || target > 90) return null
    for (let i = 0; i < EGG_READ; i++) step()
  }
  while (!w.over) step()
  return w
}

export const eggsRules: QuickRules<EggsData, EggsMove> = {
  limitMs: 115_000,
  generate(random = Math.random) {
    const eggs: EggsData['eggs'] = []
    let last = 2
    for (let n = 0; n < EGGS; n++) {
      const roll = random()
      const kind: EggKind =
        n === 5
          ? GOLD
          : n === 8
            ? ROTTEN
            : n === 13
              ? SPRING
              : n < 5
                ? WHITE
                : roll < 0.12
                  ? GOLD
                  : n > 8 && roll < 0.32
                    ? ROTTEN
                    : n > 13 && roll < 0.45
                      ? SPRING
                      : WHITE
      // Il primo non cade nel mezzo, dove il cestino sta già; gli altri mai più lontani di quanto si riesca a correre.
      const near = NESTS.flatMap((x, nest) => (nest !== last && Math.abs(x - NESTS[last]!) <= gapOf(n) * 2.3 ? [nest] : []))
      const nest = near[whole(random, 0, near.length - 1)]!
      eggs.push({
        nest,
        kind,
        ...(kind === SPRING && {
          hops: Array.from({ length: HOPS }, () => Math.round((random() < 0.5 ? -1 : 1) * between(random, 35, 100))),
        }),
      })
      if (kind !== ROTTEN) last = nest
    }
    return { eggs }
  },
  schema: z.strictObject({ slide: z.array(z.int().min(-80).max(80)).max(EGG_TICKS / EGG_READ) }),
  empty: { slide: [] },
  count(data, move) {
    const end = playEggs(data, move)
    return end && { score: end.points, tiebreak: end.tick }
  },
  lasts: (_data, { slide }) => slide.length * EGG_READ * TICK_MS,
  accuracy: (score) => curveAccuracy(EGGS_ACCURACY, score),
  samples: (data) => [aimEggs(data, 2.2, 4), aimEggs(data, 1.3, 5), aimEggs(data, 0.7, 6)],
}

/** Una mano che va verso l'uovo buono più vicino al cestino: fast è quanto corre, off di quanto sbaglia. Per i dati di prova. */
export function aimEggs(data: EggsData, fast: number, off: number): EggsMove {
  const w = beginEggs()
  const slide: number[] = []
  let [hand, target] = [50, 50]
  while (!w.over) {
    const due = w.falling
      .filter((egg) => egg.y < RIM && egg.vy > 0)
      .map((egg) => ({ egg, left: (RIM - egg.y) / egg.vy }))
      .sort((a, b) => a.left - b.left)
    const good = due.find(({ egg }) => egg.kind !== ROTTEN)
    const rotten = due.find(({ egg, left }) => egg.kind === ROTTEN && left < 16 && Math.abs(egg.x - hand) < REACH + 4)
    let want = good ? good.egg.x + ((good.egg.n % 3) - 1) * off : hand
    if (rotten && (!good || good.left > rotten.left)) want = rotten.egg.x + (rotten.egg.x > 50 ? -20 : 20)
    hand += clamp(want - hand, -fast * EGG_READ, fast * EGG_READ)
    const next = basketAt(hand)
    slide.push(next - target)
    target = next
    for (let i = 0; i < EGG_READ; i++) stepEggs(data, w, target)
  }
  return { slide }
}
