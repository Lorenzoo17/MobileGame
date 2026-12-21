import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Gelati al volo: i clienti arrivano al banco, ognuno con il suo gelato in mente, e si tocca un ingrediente alla
 * volta, dal basso in alto. Il cono finito va da solo a chi l'ha chiesto; con un ingrediente sbagliato cade tutto.
 * Ogni cliente ha una pazienza: dopo tre clienti persi la partita finisce.
 *
 * Il telefono manda solo i tocchi e quando sono stati fatti: il server rifà la giornata a scatti e trova i punti.
 */

export const TICKS_PER_SECOND = 60
export const TICK_MS = 1000 / TICKS_PER_SECOND
const seconds = (s: number) => Math.round(s * TICKS_PER_SECOND)

/** Gli ingredienti, nell'ordine delle vaschette. Gli ultimi due stanno solo in cima. */
export const INGREDIENTS = ['fragola', 'cioccolato', 'limone', 'pistacchio', 'mirtillo', 'stracciatella', 'panna', 'ciliegia'] as const
export type Ingredient = (typeof INGREDIENTS)[number]
const FLAVOURS = 6
const CREAM = 6
const CHERRY = 7

/** I posti al banco, e i clienti che si possono perdere: al terzo si chiude. */
export const PLACES = 3
export const LIVES = 3
/** Quanti clienti sono pronti per la giornata: molti più di quanti se ne riescano a servire. */
export const CUSTOMERS = 200
/** Quanto resta occupato il posto di chi se ne va, e quanto si sta fermi quando cade un cono. */
export const EXIT_TICKS = seconds(0.6)
export const SPLAT_TICKS = seconds(0.5)
/** Quando se ne va un cliente gli altri si calmano: riprendono questa parte della loro pazienza. */
export const RELIEF = 0.4

export const ORDER_POINTS = 20
export const INGREDIENT_POINTS = 5
/** I punti della velocità: tutti se si serve subito, sempre meno man mano che la pazienza finisce. */
export const SPEED_POINTS = 20

export const GELATO_LIMIT_MS = 15 * 60_000
const MAX_TICKS = GELATO_LIMIT_MS / TICK_MS
const MAX_TAPS = 6_000

export type Customer = {
  /** Gli ingredienti dal basso in alto (la posizione in INGREDIENTS). */
  order: number[]
  /** Dopo quanti scatti dal cliente prima arriva, se c'è posto. */
  gap: number
  /** Quanti scatti aspetta. */
  patience: number
  /** Quanti clienti possono stare al banco quando c'è lui. */
  crowd: number
}
export type GelatoData = { customers: Customer[] }

/** Un tocco: quanti scatti dopo quello prima, e quale ingrediente. */
export type Tap = [wait: number, ingredient: number]
export type GelatoMove = { taps: Tap[] }

export const gelatoMoveSchema: z.ZodType<GelatoMove> = z.strictObject({
  taps: z
    .array(
      z.tuple([
        z.int().min(0).max(MAX_TICKS),
        z
          .int()
          .min(0)
          .max(INGREDIENTS.length - 1),
      ]),
    )
    .max(MAX_TAPS),
})

// ---------------------------------------------------------------- La gelateria, uno scatto alla volta

/** Un cliente al banco: quale (la posizione in customers), dove, da quando e fino a quando aspetta. */
export type Waiting = { n: number; place: number; since: number; until: number }
/** Un cliente appena andato via: con i suoi punti, o 0 se non è stato servito. */
export type Gone = { n: number; place: number; at: number; points: number }

export type Shop = {
  tick: number
  queue: Waiting[]
  /** Il prossimo cliente, e quando è arrivato l'ultimo. */
  next: number
  lastIn: number
  /** Gli ingredienti sul cono che si sta facendo. */
  hand: number[]
  /** Quando è caduto l'ultimo cono (e cosa c'era sopra); fino a SPLAT_TICKS dopo non si tocca niente. */
  splat: { at: number; cone: number[] } | null
  /** Tutti quelli andati via, in ordine. */
  gone: Gone[]
  lost: number
  served: number
  /** Gli ingredienti dei gelati consegnati. */
  scoops: number
  mistakes: number
  score: number
  over: boolean
}

export const OPENING: Shop = {
  tick: 0,
  queue: [],
  next: 0,
  lastIn: 0,
  hand: [],
  splat: null,
  gone: [],
  lost: 0,
  served: 0,
  scoops: 0,
  mistakes: 0,
  score: 0,
  over: false,
}

const startsWith = (order: number[], hand: number[]) => hand.length <= order.length && hand.every((x, i) => order[i] === x)
/** Chi può ancora ricevere il cono che si ha in mano. */
export const matching = (data: GelatoData, shop: Shop, hand = shop.hand) =>
  shop.queue.filter((w) => startsWith(data.customers[w.n]!.order, hand))

export const canTap = (shop: Shop) => !shop.over && !(shop.splat && shop.tick < shop.splat.at + SPLAT_TICKS)

/** I posti in ordine di arrivo: prima quello in mezzo. */
const PLACE_ORDER = [1, 0, 2]

/** Passa uno scatto: chi ha finito la pazienza se ne va, chi trova posto entra. */
export function step(data: GelatoData, before: Shop): Shop {
  if (before.over) return before
  const shop = { ...before, tick: before.tick + 1 }
  const { tick } = shop
  const tired = shop.queue.filter((w) => w.until <= tick)
  if (tired.length) {
    shop.queue = shop.queue
      .filter((w) => w.until > tick)
      .map((w) => {
        const { patience } = data.customers[w.n]!
        return { ...w, until: Math.min(tick + patience, w.until + Math.round(patience * RELIEF)) }
      })
    shop.gone = [...shop.gone, ...tired.map((w) => ({ n: w.n, place: w.place, at: tick, points: 0 }))]
    shop.lost += tired.length
    // Il cono che era solo per lui non serve più a nessuno.
    if (shop.hand.length && !matching(data, shop).length) shop.hand = []
    if (shop.lost >= LIVES) return { ...shop, over: true }
  }
  const coming = data.customers[shop.next]
  if (!coming) return shop.queue.length ? shop : { ...shop, over: true }
  if (shop.queue.length < coming.crowd && (!shop.queue.length || tick >= shop.lastIn + coming.gap)) {
    const recent = shop.gone.slice(-PLACES)
    const place = PLACE_ORDER.find(
      (p) => !shop.queue.some((w) => w.place === p) && !recent.some((g) => g.place === p && tick < g.at + EXIT_TICKS),
    )
    if (place !== undefined) {
      shop.queue = [...shop.queue, { n: shop.next, place, since: tick, until: tick + coming.patience }]
      shop.next++
      shop.lastIn = tick
    }
  }
  return shop
}

/** I punti di un gelato consegnato, con la pazienza che restava. */
const pointsFor = (customer: Customer, left: number) =>
  ORDER_POINTS + INGREDIENT_POINTS * customer.order.length + Math.floor((SPEED_POINTS * Math.max(0, left)) / customer.patience)

/** Un ingrediente sul cono. null se in quel momento non si può toccare. */
export function tap(data: GelatoData, shop: Shop, ingredient: number): Shop | null {
  if (!canTap(shop)) return null
  const hand = [...shop.hand, ingredient]
  const able = matching(data, shop, hand)
  if (!able.length) return { ...shop, hand: [], splat: { at: shop.tick, cone: hand }, mistakes: shop.mistakes + 1 }
  // Finito: va a chi l'ha chiesto; se sono in due, a chi ha meno pazienza.
  const ready = able.filter((w) => data.customers[w.n]!.order.length === hand.length).sort((a, b) => a.until - b.until)[0]
  if (!ready) return { ...shop, hand }
  const customer = data.customers[ready.n]!
  const points = pointsFor(customer, ready.until - shop.tick)
  return {
    ...shop,
    hand: [],
    queue: shop.queue.filter((w) => w !== ready),
    gone: [...shop.gone, { n: ready.n, place: ready.place, at: shop.tick, points }],
    served: shop.served + 1,
    scoops: shop.scoops + hand.length,
    score: shop.score + points,
  }
}

/** Rifà tutta la giornata: dopo l'ultimo tocco non si serve più nessuno. null se un tocco non era possibile. */
export function replay(data: GelatoData, move: GelatoMove): Shop | null {
  let shop = OPENING
  for (const [wait, ingredient] of move.taps) {
    for (let i = 0; i < wait && !shop.over; i++) shop = step(data, shop)
    const next = tap(data, shop, ingredient)
    if (!next) return null
    shop = next
  }
  while (!shop.over) shop = step(data, shop)
  return shop
}

const TIEBREAK_TOP = 10_000
/** I punti sono quelli dei gelati consegnati; a parità vince chi ha fatto cadere meno coni. */
export function countGelato(data: GelatoData, move: GelatoMove) {
  const end = replay(data, move)
  return end && { score: end.score, tiebreak: TIEBREAK_TOP - end.mistakes }
}

/** L'ultimo tocco non può essere più avanti del tempo passato davvero (con un po' di margine per la rete). */
export function acceptableGelato(data: GelatoData, move: GelatoMove, elapsedMs: number) {
  const ticks = move.taps.reduce((sum, [wait]) => sum + wait, 0)
  return ticks * TICK_MS <= elapsedMs + 1_500 && replay(data, move) !== null
}

export const GELATO_ACCURACY: AccuracyCurve = [
  [0, 0],
  [300, 20],
  [1000, 45],
  [2000, 70],
  [3000, 90],
  [4200, 100],
]
export const gelatoAccuracy = (score: number) => curveAccuracy(GELATO_ACCURACY, score)

// ---------------------------------------------------------------- I clienti del giorno

type Random = () => number
const int = (random: Random, max: number) => Math.floor(random() * max)

/**
 * Quanto è difficile il cliente n: quanti ingredienti, quanta pazienza, quanti insieme.
 * A contare è il tempo che si ha per ogni cliente (room): cala sempre della stessa parte, senza scalini. I clienti
 * arrivano subito fitti, così l'inizio non è lento, e la pazienza cresce con la fila che ognuno si trova davanti.
 */
export function rushOf(n: number) {
  const room = 6 * Math.exp(-n / 48)
  const crowd = 1.35 + (PLACES - 1.35) * Math.min(1, n / 18)
  return {
    size: 2 + 2.6 * Math.min(1, n / 45),
    flavours: Math.min(FLAVOURS, 3 + Math.floor(n / 3)),
    patience: room * (0.45 + 0.85 * crowd),
    gap: Math.min(0.8, room * 0.4),
    crowd,
  }
}

/** Il gelato di un cliente: palline, mai tre uguali di fila, e dopo i primi a volte panna o ciliegina in cima. */
function makeOrder(size: number, flavours: number, n: number, random: Random): number[] {
  const tops: number[] = []
  if (n >= 5 && random() < 0.35) tops.push(CREAM)
  if (n >= 5 && random() < 0.35 && size - tops.length > 1) tops.push(CHERRY)
  const order: number[] = []
  while (order.length < size - tops.length) {
    const pick = int(random, flavours)
    if (order.at(-1) === pick && order.at(-2) === pick) continue
    order.push(pick)
  }
  return [...order, ...tops]
}

export function generateGelatoData(random: Random = Math.random): GelatoData {
  const customers: Customer[] = []
  for (let n = 0; n < CUSTOMERS; n++) {
    const { size, flavours, patience, gap, crowd } = rushOf(n)
    // Fra due misure vicine si sceglie a caso, più spesso la più vicina.
    const count = Math.max(2, Math.min(5, Math.floor(size + random())))
    let order = makeOrder(count, flavours, n, random)
    // Mai un gelato uguale a quello di chi è appena arrivato: si confonderebbero.
    while (customers.slice(-PLACES).some((c) => c.order.join() === order.join())) order = makeOrder(count, flavours, n, random)
    customers.push({ order, gap: seconds(gap), patience: seconds(patience), crowd: Math.min(PLACES, Math.floor(crowd + random())) })
  }
  return { customers }
}

// ---------------------------------------------------------------- Il gelataio finto, per le prove

type Skill = {
  /** Secondi per leggere un ordine, e fra un tocco e l'altro. */
  read?: number
  pace?: number
  /** Quante volte su uno sbaglia ingrediente. */
  slip?: number
  /** Dopo quanti clienti serviti smette. */
  stop?: number
  random?: Random
}
/** Serve sempre chi ha meno pazienza, a un ritmo dato. */
export function playGelato(
  data: GelatoData,
  { read = 0.6, pace = 0.35, slip = 0, stop = Infinity, random = Math.random }: Skill = {},
): GelatoMove {
  const taps: Tap[] = []
  let shop = OPENING
  let mark = 0
  let target = -1
  let ready = 0
  while (!shop.over && shop.served < stop) {
    shop = step(data, shop)
    if (!shop.queue.some((w) => w.n === target) || !shop.hand.length) {
      const first = [...shop.queue].sort((a, b) => a.until - b.until)[0]
      if (!first) continue
      if (first.n !== target) {
        target = first.n
        ready = Math.max(ready, shop.tick + seconds(read))
      }
    }
    if (shop.tick < ready || !canTap(shop)) continue
    const order = data.customers[target]!.order
    const right = order[shop.hand.length]!
    const pick = slip && random() < slip ? (right + 1) % INGREDIENTS.length : right
    taps.push([shop.tick - mark, pick])
    mark = shop.tick
    shop = tap(data, shop, pick)!
    ready = shop.tick + seconds(pace)
  }
  return { taps }
}

export const sampleGelatoMoves = (data: GelatoData): GelatoMove[] => [
  playGelato(data, { read: 0.4, pace: 0.25 }),
  playGelato(data, { read: 0.7, pace: 0.4, stop: 18 }),
  playGelato(data, { read: 1, pace: 0.6, stop: 6 }),
  { taps: [[seconds(1), 7]] },
  { taps: [] },
]
