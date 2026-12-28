import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from '../endless.ts'
import { between, seconds, TICK_MS, whole, type QuickRules } from './common.ts'

/*
 * Lancio dei coltelli: il bersaglio gira e ogni tocco pianta un coltello nel punto più basso. Chi colpisce un coltello
 * già piantato ha finito. Riempito un bersaglio ne arriva un altro, più pieno e più svelto. Gli angoli sono in giri.
 */

/** Più vicino di così a un altro coltello, ci sbatte. */
export const BLADE = 0.044
/** Quanto vicino bisogna passare per prendere la stella. */
export const STAR_REACH = 0.045
export const STAR_POINTS = 3
/** Gli scatti dal tocco a quando si pianta, e fra un lancio e l'altro. */
export const FLY = 5
export const RELOAD = 11
/** La pausa quando cambia il bersaglio. */
export const SWAP = 45
export const KNIVES_TICKS = seconds(170)
const DISCS = 30

export const KNIVES_ACCURACY: AccuracyCurve = [
  [0, 0],
  [8, 15],
  [25, 40],
  [42, 65],
  [65, 90],
  [95, 100],
]

/** Come gira (giri al secondo, quanto accelera e rallenta, ogni quanti secondi), cosa c'è già sopra, quanti ne servono. */
export type Disc = { speed: number; wobble: number; period: number; start: number; old: number[]; star: number | null; need: number }
export type KnivesData = { discs: Disc[] }
/** Gli scatti fra un lancio e l'altro. */
export type KnivesMove = { throws: number[] }

const turn = (angle: number) => angle - Math.floor(angle)
const apart = (a: number, b: number) => {
  const d = turn(a - b)
  return Math.min(d, 1 - d)
}
/** Di quanto è girato un bersaglio dopo tanti scatti; arrotondato, così è uguale su ogni telefono. */
export function angleAt({ speed, wobble, period, start }: Disc, ticks: number) {
  const t = ticks / 60
  const extra = wobble ? ((wobble * period) / (2 * Math.PI)) * (1 - Math.cos((2 * Math.PI * t) / period)) : 0
  return Math.round(turn(start + speed * t + extra) * 100_000) / 100_000
}

export type Knives = {
  tick: number
  disc: number
  /** Lo scatto in cui è cominciato questo bersaglio. */
  since: number
  /** Dove stanno i coltelli lanciati su questo bersaglio, in giri sul legno. */
  stuck: number[]
  star: boolean
  knives: number
  stars: number
  /** Il coltello che ha fatto finire la partita. */
  crash: number | null
  over: boolean
}
export const beginKnives = (): Knives => ({
  tick: 0,
  disc: 0,
  since: 0,
  stuck: [],
  star: false,
  knives: 0,
  stars: 0,
  crash: null,
  over: false,
})
export const knivesPoints = (w: Knives) => w.knives + w.stars * STAR_POINTS

/** Un lancio che parte allo scatto `at`; false se non si poteva ancora lanciare. */
export function throwKnife({ discs }: KnivesData, w: Knives, at: number): boolean {
  const disc = discs[w.disc]!
  if (w.over || at < w.since || at < w.tick) return false
  const spot = turn(-angleAt(disc, at + FLY - w.since))
  w.tick = at + RELOAD
  if ([...disc.old, ...w.stuck].some((other) => apart(other, spot) < BLADE)) {
    w.crash = spot
    w.over = true
    return true
  }
  w.stuck.push(spot)
  w.knives++
  if (disc.star !== null && !w.star && apart(disc.star, spot) < STAR_REACH) {
    w.star = true
    w.stars++
  }
  if (w.stuck.length === disc.need) nextDisc(w, at + FLY + SWAP)
  return true
}
/** Il bersaglio pieno resta in vista fino allo scatto `since`: chi disegna guarda quello prima. */
function nextDisc(w: Knives, since: number) {
  w.disc++
  w.since = w.tick = since
  w.stuck = []
  w.star = false
  if (w.disc === DISCS) w.over = true
}

export function playKnives(data: KnivesData, { throws }: KnivesMove): Knives | null {
  const w = beginKnives()
  let at = 0
  for (const gap of throws) {
    at += gap
    if (at > KNIVES_TICKS || !throwKnife(data, w, at)) return null
  }
  return w
}

export const knivesRules: QuickRules<KnivesData, KnivesMove> = {
  limitMs: 180_000,
  generate: (random = Math.random) => ({
    discs: Array.from({ length: DISCS }, (_, n) => {
      const hard = Math.min(1, n / 7)
      const old: number[] = []
      const count = Math.min(4, Math.floor(n * 0.6 + random() * 0.9))
      while (old.length < count) {
        const next = Math.round(random() * 1_000) / 1_000
        if (old.every((o) => apart(o, next) > BLADE * 2.1)) old.push(next)
      }
      let star: number | null = null
      while (star === null) {
        const next = Math.round(random() * 1_000) / 1_000
        if (old.every((o) => apart(o, next) > BLADE * 2.1)) star = next
      }
      const way = random() < 0.5 ? -1 : 1
      const speed = 0.32 + 0.38 * hard + between(random, 0, 0.06)
      return {
        speed: Math.round(way * speed * 1_000) / 1_000,
        // Dal terzo in poi accelera e rallenta; più avanti ogni tanto torna indietro.
        wobble: n < 2 ? 0 : Math.round(speed * between(random, 0.35, 0.55 + 0.75 * hard) * 1_000) / 1_000,
        period: Math.round(between(random, 2.6, 4.2) * 10) / 10,
        start: Math.round(random() * 100) / 100,
        old,
        star,
        need: Math.min(10, 6 + Math.floor(n / 2) + whole(random, 0, 1)),
      }
    }),
  }),
  schema: z.strictObject({ throws: z.array(z.int().min(0).max(KNIVES_TICKS)).max(DISCS * 10 + 1) }),
  empty: { throws: [] },
  count(data, move) {
    const end = playKnives(data, move)
    return end && { score: knivesPoints(end), tiebreak: -move.throws.reduce((a, b) => a + b, 0) }
  },
  lasts: (_data, { throws }) => throws.reduce((a, b) => a + b, 0) * TICK_MS,
  accuracy: (score) => curveAccuracy(KNIVES_ACCURACY, score),
  samples: (data) => [aimKnives(data, 1.9, 40), aimKnives(data, 1.3, 14), { throws: [30] }, aimKnives(data, 0, 60)],
}

/** Chi lancia appena il posto è libero per tante volte la larghezza del coltello. */
export function aimKnives(data: KnivesData, room: number, max: number, miss: () => number = () => 0): KnivesMove {
  const w = beginKnives()
  const throws: number[] = []
  let last = 0
  for (let at = 20; at < KNIVES_TICKS - 60 && !w.over && throws.length < max; at++) {
    if (at < w.tick || at < w.since) continue
    const disc = data.discs[w.disc]!
    const spot = turn(-angleAt(disc, at + FLY - w.since))
    if ([...disc.old, ...w.stuck].some((other) => apart(other, spot) < BLADE * room)) continue
    const when = Math.max(at, w.tick, at + Math.round(miss()))
    if (!throwKnife(data, w, when)) continue
    throws.push(when - last)
    last = when
    at = when
  }
  return { throws }
}
