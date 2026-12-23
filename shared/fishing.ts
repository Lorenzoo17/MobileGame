import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * La pesca magnetica: una vasca rotonda con tre giostre di premi che girano sull'acqua, e un magnete appeso sopra.
 * La corrente accelera e ogni tanto cambia verso; corone e stelle si tuffano, i pesci guizzano.
 * Il magnete scorre solo a destra e a sinistra, lungo il diametro della vasca; quando si rilascia scende e si attacca
 * a tutto quello che tocca in quel momento. Niente fortuna: conta soltanto dove e quando.
 *
 * La posizione di ogni premio è una formula del tempo, uguale sul telefono e sul server, che riceve solo i lanci.
 * Le misure sono in quadretti, con il centro della vasca in (0, 0) e le y verso chi guarda.
 */

/** Quanto dura la partita, e quante volte si può calare il magnete. */
export const PLAY_MS = 60_000
export const CASTS = 10
/** Dal rilascio, quando il magnete tocca l'acqua e quando è di nuovo pronto. */
export const DROP_MS = 480
export const BUSY_MS = 1_500
/** L'ultimo lancio può partire proprio allo scadere: gli si lascia il tempo di risalire. */
export const FISHING_LIMIT_MS = PLAY_MS + BUSY_MS + 1_000

/** Quanto è larga la vasca, e fin dove arriva il magnete. */
export const TUB = 3.4
export const REACH_X = 3
/** Quanto è grande il magnete, e quanto bisogna essere vicini al centro del premio per prenderlo in pieno. */
export const MAGNET = 0.26
export const CENTRE = 0.16

export const PRIZES = ['corona', 'stella', 'pesce', 'papera', 'stivale', 'lattina'] as const
export type Prize = (typeof PRIZES)[number]
/** Il raggio e quanti punti vale: i premi piccoli valgono di più. */
export const PRIZE_INFO: Record<Prize, { r: number; value: number }> = {
  corona: { r: 0.27, value: 50 },
  stella: { r: 0.31, value: 30 },
  pesce: { r: 0.37, value: 20 },
  papera: { r: 0.42, value: 10 },
  stivale: { r: 0.4, value: -15 },
  lattina: { r: 0.34, value: -15 },
}
export const isJunk = (kind: Prize) => PRIZE_INFO[kind].value < 0

/** Le tre giostre, da dentro a fuori: raggio, quanti posti, e quanto girano all'inizio (radianti al secondo). */
export const RINGS = [
  { radius: 0.75, seats: 3, spin: 1.2 },
  { radius: 1.75, seats: 8, spin: 0.7 },
  { radius: 2.75, seats: 12, spin: 0.49 },
] as const
/** Quanto si va più in fretta alla fine della partita, rispetto all'inizio: sale sempre dello stesso poco. */
const SPEED_UP = 1.35
/** Ogni premio ondeggia un pochino avanti e indietro. */
const SWAY = 0.05

/** Quanto ci mette una corrente a fermarsi e ripartire dall'altra parte. */
export const FLIP_MS = 1_700
/** Quando cambia una corrente: tre volte a partita, ogni volta una giostra diversa. */
const FLIPS_AT = [15_000, 28_000, 41_000]

/** Corone e stelle dopo un po' cominciano a tuffarsi: sott'acqua non si prendono. */
export const DIVE_FROM = 4_000
const DIVE_EVERY = 5_200
/** Quanto ci mettono a scendere (e a risalire), e quanto restano giù. */
const DIVE_SLOPE = 380
const DIVE_DOWN = 1_300
const DIVERS: readonly Prize[] = ['corona', 'stella']

/** I pesci non vanno dritti: scattano avanti e rallentano. Di quanto (quadretti) e ogni quanto (secondi). */
const DART = 0.2
const DART_EVERY = 2.3

export type Floater = {
  kind: Prize
  ring: number
  /** Dove si trova all'inizio, in millesimi di giro. */
  start: number
  /** Da che punto comincia a ondeggiare, in millesimi. */
  sway: number
  /** Per chi si tuffa o guizza: dopo quanti ms comincia. */
  phase: number
}
export type Current = {
  /** Millesimi di radiante al secondo; il segno è il verso. */
  spin: number
  /** Quando cambia verso (ms). */
  flips: number[]
}
export type FishingData = { floaters: Floater[]; currents: Current[] }

/** Un lancio: quando si rilascia (ms dall'inizio) e dove sta il magnete (millesimi di quadretto dal centro). */
export type Cast = [at: number, x: number]
export type FishingMove = { casts: Cast[] }

export const fishingMoveSchema: z.ZodType<FishingMove> = z.strictObject({
  casts: z
    .array(
      z.tuple([
        z.int().min(0).max(PLAY_MS),
        z
          .int()
          .min(-REACH_X * 1000)
          .max(REACH_X * 1000),
      ]),
    )
    .max(CASTS),
})

// ---------------------------------------------------------------- Dove sta ogni premio

const TURN = 2 * Math.PI
/** Il seno fatto con sole somme e prodotti: Math.sin può cambiare all'ultima cifra da un telefono all'altro. */
function sine(angle: number) {
  let a = angle - TURN * Math.round(angle / TURN)
  if (a > Math.PI / 2) a = Math.PI - a
  if (a < -Math.PI / 2) a = -Math.PI - a
  const s = a * a
  return a * (1 - (s / 6) * (1 - (s / 20) * (1 - (s / 42) * (1 - (s / 72) * (1 - s / 110)))))
}

/** Quanta strada ha fatto una corrente dopo s secondi, se all'inizio andasse a 1 al secondo; e verso dove va (da -1 a 1). */
function drift(flips: readonly number[], s: number) {
  const k = (SPEED_UP * 1000) / PLAY_MS
  const upTo = (u: number) => u + (k * u * u) / 2
  const f = FLIP_MS / 1000
  let way = 0
  let dir = 1
  let from = 0
  for (const flip of flips) {
    const at = flip / 1000
    if (s <= at) break
    way += dir * (upTo(at) - upTo(from))
    // Mentre gira il verso passa piano da dir a -dir: qui sotto c'è la somma esatta.
    const v = Math.min(s - at, f)
    const a = 1 + k * at
    way += dir * (a * v + (k * v * v) / 2 - (a * v * v) / f - (2 * k * v * v * v) / (3 * f))
    if (s < at + f) return { way, dir: dir * (1 - (2 * v) / f) }
    dir = -dir
    from = at + f
  }
  return { way: way + dir * (upTo(s) - upTo(from)), dir }
}

/** Dov'è arrivata una corrente: di quanti radianti ha girato, e il verso in questo momento (da -1 a 1, 0 = ferma). */
export function currentAt({ spin, flips }: Current, t: number) {
  const { way, dir } = drift(flips, t / 1000)
  return { turned: (spin / 1000) * way, dir: spin < 0 ? -dir : dir }
}

/** Quanto è sott'acqua: 0 a galla, 1 tutto giù. */
export function diveOf({ kind, phase }: Floater, t: number) {
  const since = t - DIVE_FROM - phase
  if (!DIVERS.includes(kind) || since < 0) return 0
  const ms = since % DIVE_EVERY
  return Math.max(0, Math.min(1, ms / DIVE_SLOPE, (DIVE_SLOPE * 2 + DIVE_DOWN - ms) / DIVE_SLOPE))
}

/** Dove si trova un premio dopo t millisecondi, e verso dove guarda (radianti, da x verso y). */
export function placeOf({ currents }: FishingData, { kind, ring, start, sway, phase }: Floater, t: number) {
  const { radius } = RINGS[ring]!
  const s = t / 1000
  const { turned, dir } = currentAt(currents[ring]!, t)
  const dart = kind === 'pesce' ? (DART * sine((TURN * (s + phase / 1000)) / DART_EVERY)) / radius : 0
  const angle = (TURN * start) / 1000 + turned + dart
  const r = radius + SWAY * sine((TURN * sway) / 1000 + 1.3 * s)
  return { x: r * sine(angle + Math.PI / 2), y: r * sine(angle), heading: angle + (dir * Math.PI) / 2 }
}

// ---------------------------------------------------------------- La pesca

export type Caught = {
  /** Quale premio (la posizione in floaters). */
  n: number
  kind: Prize
  /** Quanto era lontano dal centro del magnete. */
  off: number
  centred: boolean
  points: number
}
export type Haul = { at: number; x: number; caught: Caught[]; points: number }

/** Che cosa si attacca al magnete che tocca l'acqua in x al momento t. */
export function touching(data: FishingData, taken: ReadonlySet<number>, x: number, t: number): Caught[] {
  return data.floaters
    .flatMap((floater, n): Caught[] => {
      if (taken.has(n)) return []
      if (diveOf(floater, t) > 0.5) return []
      const { r, value } = PRIZE_INFO[floater.kind]
      const place = placeOf(data, floater, t)
      const [dx, dy] = [place.x - x, place.y]
      const off = Math.sqrt(dx * dx + dy * dy)
      if (off > r + MAGNET) return []
      const centred = value > 0 && off <= CENTRE
      return [{ n, kind: floater.kind, off, centred, points: centred ? value * 2 : value }]
    })
    .sort((a, b) => a.off - b.off)
}

/** Tutti i lanci, uno dopo l'altro. null se due sono troppo vicini: il magnete non era ancora risalito. */
export function haulsOf(data: FishingData, { casts }: FishingMove): Haul[] | null {
  const taken = new Set<number>()
  const hauls: Haul[] = []
  for (const [at, x] of casts) {
    if (at < (hauls.at(-1)?.at ?? -BUSY_MS) + BUSY_MS) return null
    const caught = touching(data, taken, x / 1000, at + DROP_MS)
    for (const { n } of caught) taken.add(n)
    hauls.push({ at, x, caught, points: caught.reduce((sum, c) => sum + c.points, 0) })
  }
  return hauls
}

/** Il totale: può scendere, ma mai sotto zero. */
export const totalOf = (hauls: readonly Haul[]) => hauls.reduce((sum, h) => Math.max(0, sum + h.points), 0)

/** Quanto si è lontani dal centro in media, in millesimi, contando solo i premi buoni. null se non se ne è preso nessuno. */
export function meanOff(hauls: readonly Haul[]) {
  const prizes = hauls.flatMap((h) => h.caught.filter((c) => !isJunk(c.kind)))
  return prizes.length ? Math.round((1000 * prizes.reduce((sum, c) => sum + c.off, 0)) / prizes.length) : null
}

const TIEBREAK_TOP = 1_000
/** Il valore di quello che si è pescato (il doppio se preso al centro); a parità vince chi è più preciso. */
export function countFishing(data: FishingData, move: FishingMove) {
  const hauls = haulsOf(data, move)
  if (!hauls) return null
  const off = meanOff(hauls)
  return { score: totalOf(hauls), tiebreak: off === null ? 0 : TIEBREAK_TOP - off }
}

/** L'ultimo lancio non può essere più avanti del tempo passato davvero (con un po' di margine per la rete). */
export const acceptableFishing = (data: FishingData, move: FishingMove, elapsedMs: number) =>
  haulsOf(data, move) !== null && move.casts.every(([at]) => at <= elapsedMs + 1_500)

export const FISHING_ACCURACY: AccuracyCurve = [
  [0, 0],
  [60, 20],
  [150, 45],
  [300, 67],
  [420, 86],
  [540, 100],
]
export const fishingAccuracy = (score: number) => curveAccuracy(FISHING_ACCURACY, score)

// ---------------------------------------------------------------- La vasca del giorno

type Random = () => number
const int = (random: Random, max: number) => Math.min(max - 1, Math.floor(random() * max))

/** Quanta acqua resta fra un premio e lo scarto che lo segue. */
const CLOSE = 0.08

/** Che cosa c'è nella vasca: sempre le stesse cose, cambia dove stanno. */
export const STOCK: Record<Prize, number> = { corona: 2, stella: 3, pesce: 4, papera: 5, stivale: 4, lattina: 5 }

export function generateFishingData(random: Random = Math.random): FishingData {
  const kinds = PRIZES.flatMap((kind) => Array.from({ length: STOCK[kind] }, () => kind))
  for (let i = kinds.length - 1; i > 0; i--) {
    const j = int(random, i + 1)
    ;[kinds[i], kinds[j]] = [kinds[j]!, kinds[i]!]
  }
  /** Il posto dopo sulla stessa giostra. */
  const nextTo = (n: number) => {
    let first = 0
    for (const { seats } of RINGS) {
      if (n < first + seats) return first + ((n - first + 1) % seats)
      first += seats
    }
    return n
  }
  // Ogni corona ha uno scarto alle calcagna: chi sbaglia di poco se lo porta su.
  const escorts = new Set<number>()
  for (const [n, kind] of kinds.entries()) {
    if (kind !== 'corona') continue
    const next = nextTo(n)
    if (!isJunk(kinds[next]!)) {
      const other = kinds.findIndex((k, i) => isJunk(k) && !escorts.has(i))
      // Due corone di fila: basta la seconda.
      if (kinds[next] === 'corona' || other < 0) continue
      ;[kinds[next], kinds[other]] = [kinds[other]!, kinds[next]!]
    }
    escorts.add(next)
  }
  const floaters: Floater[] = []
  RINGS.forEach(({ radius, seats }, ring) => {
    const from = int(random, 1000)
    const first = floaters.length
    for (let i = 0; i < seats; i++) {
      const [kind, before] = [kinds[first + i]!, kinds[first + ((i + seats - 1) % seats)]!]
      let place = i / seats
      if (isJunk(kind) && (before === 'corona' || before === 'stella')) {
        const gap = PRIZE_INFO[before].r + PRIZE_INFO[kind].r + CLOSE
        place = (i - 1) / seats + (2 * Math.asin(gap / (2 * radius))) / TURN
      }
      floaters.push({ kind, ring, start: Math.round(from + place * 1000 + 1000) % 1000, sway: 0, phase: int(random, DIVE_EVERY) })
    }
    // Chi sta sulla stessa giostra ondeggia insieme: non ci si urta mai.
    const sway = int(random, 1000)
    for (const floater of floaters.slice(first)) floater.sway = sway
  })
  // Ogni giorno le correnti hanno un verso e un passo un po' diversi, e cambiano in un ordine diverso.
  const order = [0, 1, 2]
  for (let i = 2; i > 0; i--) {
    const j = int(random, i + 1)
    ;[order[i], order[j]] = [order[j]!, order[i]!]
  }
  const currents = RINGS.map(({ spin }, ring): Current => ({
    spin: Math.round(spin * (0.92 + 0.16 * random()) * 1000) * (random() < 0.5 ? -1 : 1),
    flips: [FLIPS_AT[order[ring]!]! + int(random, 3_000)],
  }))
  return { floaters, currents }
}

// ---------------------------------------------------------------- Il pescatore finto, per le prove

/** Un numero a caso intorno a zero, a campana. */
const about = (random: Random) => random() + random() + random() + random() - 2

type Skill = {
  /** Di quanto sbaglia il momento (ms) e il posto (quadretti), e quanto ci mette a scegliere (ms). */
  late?: number
  aside?: number
  think?: number
  random?: Random
}
/** Guarda avanti qualche secondo, sceglie il lancio che rende di più e lo fa, sbagliando un po'. */
export function playFishing(data: FishingData, { late = 0, aside = 0, think = 1_000, random = Math.random }: Skill = {}): FishingMove {
  const casts: Cast[] = []
  const taken = new Set<number>()
  let now = 500
  while (casts.length < CASTS && now + think < PLAY_MS) {
    let best: { at: number; x: number; worth: number } | null = null
    for (let at = now + think; at < Math.min(PLAY_MS, now + think + 3_000); at += 40) {
      for (const [n, floater] of data.floaters.entries()) {
        if (taken.has(n) || isJunk(floater.kind)) continue
        const { x, y } = placeOf(data, floater, at + DROP_MS)
        if (Math.abs(y) > 0.05 || Math.abs(x) > REACH_X) continue
        const worth = touching(data, taken, x, at + DROP_MS).reduce((sum, c) => sum + c.points, 0) - (at - now) / 400
        if (!best || worth > best.worth) best = { at, x, worth }
      }
    }
    if (!best) {
      now += 500
      continue
    }
    const at = Math.min(PLAY_MS, Math.max(now, Math.round(best.at + about(random) * late)))
    const x = Math.max(-REACH_X, Math.min(REACH_X, best.x + about(random) * aside))
    casts.push([at, Math.round(x * 1000)])
    for (const { n } of touching(data, taken, casts.at(-1)![1] / 1000, at + DROP_MS)) taken.add(n)
    now = at + BUSY_MS
  }
  return { casts }
}

export function sampleFishingMoves(data: FishingData): FishingMove[] {
  const { casts } = playFishing(data)
  return [{ casts }, { casts: casts.slice(0, 6) }, { casts: casts.slice(0, 3) }, { casts: casts.slice(0, 1) }, { casts: [] }]
}
