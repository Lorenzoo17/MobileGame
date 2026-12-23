import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Popcorn al volo: la macchina dei popcorn ha un quadrante con un ago che va avanti e indietro. Si tocca per fermarlo:
 * sul verde scoppiettano i popcorn (di più quanto più si è al centro), sull'azzurro valgono il doppio. Sulla fascia
 * chiara non succede niente, ma la macchina si scalda e il tempo cala; sul rosso, o a tempo finito, si brucia tutto.
 * Tre colpi buoni riempiono un secchiello, poi si passa al livello dopo. Senza fine.
 *
 * Le posizioni sul quadrante vanno da 0 (tutto a sinistra) a 1000. Solo conti semplici: con gli stessi tocchi, il
 * telefono e il server vedono l'ago nello stesso punto.
 */

export type Kind = 'verde' | 'azzurro' | 'rosso'
export type Zone = { kind: Kind; from: number; to: number }
export type Dial = {
  zones: Zone[]
  /** Quanto ci mette l'ago da una parte all'altra, e da che parte comincia. */
  sweepMs: number
  right: boolean
  /** Il passo dell'ago: 0 sempre uguale; sopra lo zero corre in mezzo, sotto corre ai lati. */
  uneven: number
  /** Di quanto le fasce colorate scivolano avanti e indietro, e in quanto tempo fanno il giro. */
  slide: number
  slideMs: number
  /** Uno sbuffo di vapore che copre un pezzo di quadrante, mai sopra a una fascia buona. */
  steam: [from: number, to: number] | null
  /** Quanto tempo c'è prima che si bruci. */
  ms: number
}
export type PopcornData = { dials: Dial[] }
/** I tocchi: dopo quanti ms dall'inizio della partita. */
export type PopcornMove = { taps: number[] }

export const FULL = 1000
/** Colpi buoni per riempire un secchiello. */
export const HITS = 3
/** Molti più secchielli di quanti se ne riescano a riempire. */
export const LEVELS = 40
export const START_MS = 1_100
/** Dal colpo buono al quadrante dopo, e al secchiello dopo. */
export const NEXT_MS = 520
export const BUCKET_MS = 1_150
/** Un tocco a vuoto toglie questa parte del tempo, e per un attimo i tocchi non contano. */
export const MISS_PART = 0.34
export const SHOCK_MS = 260
export const POPCORN_LIMIT_MS = 12 * 60_000
/** A parità di popcorn vince chi ci ha messo meno. */
const SLOWEST_MS = POPCORN_LIMIT_MS

export const levelOf = (dial: number) => Math.floor(dial / HITS)

/** Le novità arrivano una alla volta; l'ago accelera e il verde si stringe sempre dello stesso poco. */
export function planOf(n: number) {
  const sweepMs = Math.max(560, 1_700 - 60 * n)
  return {
    sweepMs,
    green: Math.max(52, 190 - 8 * n),
    /** Quanto spesso c'è l'azzurro, e quanto spesso un secondo verde più stretto. */
    blue: n < 1 ? 0 : 0.8,
    second: n < 2 ? 0 : 0.4,
    reds: n < 2 ? 0 : Math.min(4, 1 + Math.floor((n - 2) / 3)),
    /** Quanto spesso un rosso sta attaccato a una fascia buona. */
    tight: Math.min(0.9, 0.2 + 0.05 * n),
    slide: n < 3 ? 0 : Math.min(110, 34 + 6 * (n - 3)),
    steam: n < 6 ? 0 : 0.6,
    uneven: n < 9 ? 0 : 0.55,
    ms: Math.max(2_600, Math.round(sweepMs * 3.4)),
  }
}

// ---------------------------------------------------------------- L'ago

/** Un va e vieni regolare fra 0 e 1, che parte da 0 e torna a 0 dopo due unità. */
const sway = (x: number) => {
  const rest = x % 2
  return rest > 1 ? 2 - rest : rest
}
/** Dov'è l'ago dopo t ms dall'inizio del quadrante. */
export function needleAt({ sweepMs, right, uneven }: Dial, t: number) {
  const x = sway(Math.max(0, t) / sweepMs)
  const eased = x + uneven * (x * x * (3 - 2 * x) - x)
  return FULL * (right ? 1 - eased : eased)
}
/** Di quanto sono spostate le fasce: partono dal loro posto. */
export const slideAt = ({ slide, slideMs }: Dial, t: number) => (slide ? slide * (2 * sway(Math.max(0, t) / slideMs + 0.5) - 1) : 0)
/** La fascia colorata sotto l'ago in quel momento. */
export function zoneAt(dial: Dial, t: number) {
  const at = needleAt(dial, t) - slideAt(dial, t)
  return dial.zones.find((zone) => at >= zone.from && at <= zone.to) ?? null
}

// ---------------------------------------------------------------- La partita

export type Hit = {
  dial: number
  at: number
  /** Quanto si è lontani dal centro della fascia: −1 e 1 sono i bordi. */
  off: number
  kind: Kind
  popcorn: number
}
export type Play = {
  dial: number
  /** Quando comincia il quadrante in corso, e quando si brucia. */
  start: number
  end: number
  /** Fino a quando la scossa non fa toccare. */
  shock: number
  misses: number
  hits: Hit[]
  popcorn: number
  over: { why: 'rosso' | 'tempo' | 'finito'; at: number } | null
}

export const opening = ({ dials }: PopcornData): Play => ({
  dial: 0,
  start: START_MS,
  end: START_MS + dials[0]!.ms,
  shock: 0,
  misses: 0,
  hits: [],
  popcorn: 0,
  over: null,
})

/** Porta la partita fino all'istante t: conta solo se intanto il tempo è finito. */
export const advance = (play: Play, t: number): Play =>
  play.over || t < play.end ? play : { ...play, over: { why: 'tempo', at: play.end } }

export const popcornOf = (kind: Kind, off: number) => (kind === 'azzurro' ? 2 : 1) * (10 + Math.round(10 * (1 - Math.abs(off))))

/** Un tocco; null = in quel momento non si può. */
export function tap({ dials }: PopcornData, before: Play, t: number): Play | null {
  const play = advance(before, t)
  if (play.over || t < play.start || t < play.shock) return null
  const dial = dials[play.dial]!
  const zone = zoneAt(dial, t - play.start)
  if (!zone) {
    const end = play.end - Math.round(dial.ms * MISS_PART)
    return advance({ ...play, end: Math.max(t, end), shock: t + SHOCK_MS, misses: play.misses + 1 }, t)
  }
  if (zone.kind === 'rosso') return { ...play, over: { why: 'rosso', at: t } }
  const at = needleAt(dial, t - play.start) - slideAt(dial, t - play.start)
  const off = ((at - zone.from) / (zone.to - zone.from)) * 2 - 1
  const popcorn = popcornOf(zone.kind, off)
  const hits = [...play.hits, { dial: play.dial, at: t, off, kind: zone.kind, popcorn }]
  const next = dials[play.dial + 1]
  const done = { ...play, hits, popcorn: play.popcorn + popcorn, shock: 0 }
  if (!next) return { ...done, over: { why: 'finito', at: t } }
  const start = t + (hits.length % HITS ? NEXT_MS : BUCKET_MS)
  return { ...done, dial: play.dial + 1, start, end: start + next.ms }
}

/** Rifà tutta la partita dai tocchi, fino a quando si brucia; null = tocchi che non tornano. */
export function replay(data: PopcornData, { taps }: PopcornMove): (Play & { over: NonNullable<Play['over']> }) | null {
  let play = opening(data)
  let last = -1
  for (const t of taps) {
    if (t <= last) return null
    last = t
    const next = tap(data, play, t)
    if (!next) return null
    play = next
  }
  return advance(play, Infinity) as Play & { over: NonNullable<Play['over']> }
}

export function countPopcorn(data: PopcornData, move: PopcornMove) {
  const end = replay(data, move)
  return end && { score: end.popcorn, tiebreak: end.hits.length ? Math.max(0, SLOWEST_MS - end.hits.at(-1)!.at) : 0 }
}

/** I tocchi tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export const acceptablePopcorn = (data: PopcornData, move: PopcornMove, elapsedMs: number) =>
  !!replay(data, move) && (move.taps.at(-1) ?? 0) <= elapsedMs + 1_500

export const popcornMoveSchema = z.strictObject({
  taps: z.array(z.number().int().min(0).max(POPCORN_LIMIT_MS)).max(LEVELS * HITS * 4),
})

export const POPCORN_ACCURACY: AccuracyCurve = [
  [0, 0],
  [100, 25],
  [300, 55],
  [600, 80],
  [1_000, 100],
]
export const popcornAccuracy = (popcorn: number) => curveAccuracy(POPCORN_ACCURACY, popcorn)

// ---------------------------------------------------------------- Come nasce un quadrante

type Random = () => number
const between = (random: Random, a: number, b: number) => Math.round(a + (b - a) * random())
function shuffled<T>(random: Random, items: readonly T[]) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.floor(random() * (i + 1)))
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}

/** Quanto spazio chiaro resta ai due lati del quadrante e fra un gruppo di fasce e l'altro. */
const EDGE = 45
const GAP = 40

export function generateDial(n: number, random: Random = Math.random): Dial {
  const plan = planOf(n)
  const green = Math.round(plan.green * (0.88 + 0.24 * random()))
  const slide = random() < 0.65 ? plan.slide : 0
  const room = FULL - 2 * (EDGE + slide)

  // Prima i gruppi: ogni fascia buona, con i rossi che le stanno attaccati; poi i rossi sciolti.
  type Block = { kind: Kind; size: number }[]
  const blocks: Block[] = [[{ kind: 'verde', size: green }]]
  if (random() < plan.second) blocks.push([{ kind: 'verde', size: Math.round(green * 0.7) }])
  if (random() < plan.blue) {
    const blue = { kind: 'azzurro' as const, size: Math.max(30, Math.round(green * 0.42)) }
    if (random() < 0.5) blocks.push([blue])
    else blocks[0]![random() < 0.5 ? 'unshift' : 'push'](blue)
  }
  const good = blocks.length
  const sizeOf = (list: Block[]) => list.flat().reduce((sum, part) => sum + part.size, 0) + GAP * (list.length - 1)
  for (let k = 0; k < plan.reds; k++) {
    const red = { kind: 'rosso' as const, size: between(random, 55, 105) }
    if (sizeOf(blocks) + red.size + GAP > room) break
    const block = blocks[Math.min(good - 1, Math.floor(random() * good))]!
    const [head, tail] = [block[0]!.kind === 'rosso', block.at(-1)!.kind === 'rosso']
    if (random() < plan.tight && !(head && tail)) block[head || (!tail && random() < 0.5) ? 'push' : 'unshift'](red)
    else blocks.push([red])
  }

  // Poi lo spazio che avanza si divide a caso. Il primo verde non sta mai subito dove parte l'ago.
  const right = random() < 0.5
  let zones: Zone[] = []
  for (let attempt = 0; attempt < 24; attempt++) {
    const order = shuffled(random, blocks)
    const cuts = order.map(() => random())
    const spare = room - sizeOf(blocks)
    const sum = cuts.reduce((a, b) => a + b, 0) + random() || 1
    let x = EDGE + slide
    zones = []
    for (const [i, block] of order.entries()) {
      x += Math.floor((spare * cuts[i]!) / sum) + (i ? GAP : 0)
      for (const { kind, size } of block) {
        zones.push({ kind, from: x, to: x + size })
        x += size
      }
    }
    const first = zones.filter((zone) => zone.kind !== 'rosso').map((zone) => (right ? FULL - zone.to : zone.from))
    if (Math.min(...first) >= 230) break
  }

  // Il vapore va nello spazio più largo senza fasce buone, e lì nasconde l'ago.
  let steam: Dial['steam'] = null
  if (!slide && random() < plan.steam) {
    const walls = [0, ...zones.filter((zone) => zone.kind !== 'rosso').flatMap((zone) => [zone.from, zone.to]), FULL]
    const [from, to] = Array.from({ length: walls.length / 2 }, (_, i) => [walls[2 * i]!, walls[2 * i + 1]!] as const).sort(
      (a, b) => b[1] - b[0] - (a[1] - a[0]),
    )[0]!
    const wide = Math.min(360, to - from - 90)
    if (wide >= 150) {
      const start = from + Math.round((to - from - wide) / 2)
      steam = [start, start + wide]
    }
  }
  return {
    zones,
    sweepMs: Math.round(plan.sweepMs * (0.92 + 0.16 * random())),
    right,
    uneven: random() < 0.6 ? (random() < 0.5 ? plan.uneven : -plan.uneven) : 0,
    slide,
    slideMs: slide ? between(random, 1_300, 1_800) : 1,
    steam,
    ms: plan.ms,
  }
}

export const generatePopcornData = (random: Random = Math.random): PopcornData => ({
  dials: Array.from({ length: LEVELS * HITS }, (_, i) => generateDial(levelOf(i), random)),
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

type Skill = {
  /** Di quanti ms sbaglia di solito il momento. */
  slip?: number
  /** Punta all'azzurro quando pensa di farcela. */
  bold?: boolean
  random?: Random
}
/** Ogni volta sceglie una fascia, aspetta che l'ago ci arrivi e tocca, un po' prima o un po' dopo. */
export function playPopcorn(data: PopcornData, { slip = 30, bold = true, random = Math.random }: Skill = {}): PopcornMove {
  const taps: number[] = []
  let play = opening(data)
  // Una campana fatta in casa: la somma di tanti numeri a caso.
  const bell = () => Array.from({ length: 12 }, () => random()).reduce((a, b) => a + b, 0) - 6
  while (!play.over) {
    const dial = data.dials[play.dial]!
    const noise = slip * (dial.steam ? 1.3 : 1) * (dial.slide ? 1.25 : 1) * (dial.uneven ? 1.3 : 1)
    // Tutti i passaggi al centro di una fascia buona, dopo il tempo di guardare.
    const from = Math.max(play.shock, play.start) - play.start + 240
    const passes: { t: number; value: number }[] = []
    for (const zone of dial.zones) {
      if (zone.kind === 'rosso') continue
      const middle = (zone.from + zone.to) / 2
      const half = ((zone.to - zone.from) / 2 / FULL) * dial.sweepMs
      const sure = Math.min(1, half / (2 * noise + 1))
      const value = (zone.kind === 'azzurro' ? (bold ? 2 : 0.2) : 1) * sure ** 3
      const side = (t: number) => needleAt(dial, t) - slideAt(dial, t) > middle
      for (let t = from; t + play.start < play.end - 150; t += 6) if (side(t) !== side(t + 6)) passes.push({ t: t + 3, value })
    }
    // Aspettare costa un po': fra due occasioni quasi uguali si prende la prima.
    const best = passes.sort((a, b) => b.value - b.t / 9_000 - (a.value - a.t / 9_000))[0]
    if (!best) break
    const at = Math.max(play.start, play.shock, (taps.at(-1) ?? 0) + 1, Math.round(play.start + best.t + noise * bell()))
    const next = tap(data, play, at)
    if (!next) break
    taps.push(at)
    play = next
  }
  return { taps }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const samplePopcornMoves = (data: PopcornData): PopcornMove[] => [
  playPopcorn(data, { slip: 18 }),
  playPopcorn(data, { slip: 32 }),
  playPopcorn(data, { slip: 50, bold: false }),
  playPopcorn(data, { slip: 80 }),
  { taps: [] },
]
