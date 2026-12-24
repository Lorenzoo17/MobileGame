import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Il biglietto segreto: su ogni biglietto ci sono le stesse figure in un ordine diverso, e uno solo è quello vincente.
 * Quando si prova un biglietto sbagliato si scopre quante figure sono al posto giusto, ma non quali: così si scartano gli
 * altri, un po' alla volta. Un biglietto è già provato: è l'indizio da cui si parte. Le prove sono poche e il tempo anche; quando finiscono, finisce la partita. Senza fine.
 */

export type TicketLevel = {
  /** Le figure di ogni biglietto, da sinistra a destra: numeri da 0 a SYMBOLS − 1. */
  tickets: number[][]
  /** Qual è il biglietto vincente. */
  secret: number
  /** Il biglietto già provato all'inizio, con almeno due figure giuste; manca nelle sfide nate prima. */
  clue?: number
  limitMs: number
}
export type TicketData = {
  levels: TicketLevel[]
  /** Quanto si resta in più a guardare quali figure erano giuste, se si è sbagliato; manca nelle sfide nate prima. */
  lookMs?: number
}
/** Un biglietto provato: dopo quanti ms dall'inizio della partita, e quale. */
export type Pick = [at: number, ticket: number]
export type TicketMove = { picks: Pick[] }

export const SYMBOLS = 6
export const LEVELS = 40
/** Quante prove ci sono a ogni livello. */
export const TRIES = 4
export const START_MS = 900
/** Dal biglietto vincente al livello dopo, e il fiato fra una prova e l'altra: due tocchi di fila non bruciano due prove. */
export const NEXT_MS = 1_300
export const PAUSE_MS = 350
export const LOOK_MS = 900

/** Quanto è difficile un livello: sale piano, un po' alla volta. */
export function planOf(n: number) {
  return {
    figures: n < 5 ? 4 : 5,
    tickets: n < 2 ? 6 : n < 5 ? 8 : n < 9 ? 10 : 12,
    /** Quanti biglietti restano possibili dopo l'indizio, compreso il vincente. */
    maybe: n < 2 ? 3 : n < 7 ? 4 : 5,
    limitMs: Math.round(50_000 * 0.92 ** n),
  }
}

/** Quante figure di un biglietto sono al posto giusto rispetto a un altro. */
export const hitsOf = (a: number[], b: number[]) => a.reduce((sum, figure, i) => sum + (figure === b[i] ? 1 : 0), 0)

// ---------------------------------------------------------------- La partita

export type Tried = { ticket: number; hits: number }
export type Won = { level: number; ms: number; tries: number; coins: number }
export type Play = {
  level: number
  /** Da quando corre il tempo di questo livello, quando finisce, e da quando si può provare un biglietto. */
  start: number
  end: number
  free: number
  /** I biglietti sbagliati già provati in questo livello, a cominciare dall'indizio. */
  tried: Tried[]
  won: Won[]
  coins: number
  over: { why: 'prove' | 'tempo' | 'finito'; at: number } | null
}

/** Quello che si sa all'inizio di un livello. */
const clueOf = ({ tickets, secret, clue }: TicketLevel): Tried[] =>
  clue === undefined ? [] : [{ ticket: clue, hits: hitsOf(tickets[clue]!, tickets[secret]!) }]
/** Quante prove si sono fatte in questo livello: l'indizio non conta. */
export const triesOf = (level: TicketLevel, tried: Tried[]) => tried.length - (level.clue === undefined ? 0 : 1)

export const opening = (data: TicketData): Play => ({
  level: 0,
  start: START_MS,
  end: START_MS + data.levels[0]!.limitMs,
  free: START_MS,
  tried: clueOf(data.levels[0]!),
  won: [],
  coins: 0,
  over: null,
})

/** Fino a 100 gettoni a livello: 40 per averlo trovato, 10 per ogni prova risparmiata, 30 per il tempo. */
export const coinsOf = (level: TicketLevel, tries: number, ms: number) =>
  40 + 10 * (TRIES - tries) + Math.round(30 * Math.max(0, 1 - ms / level.limitMs))

/** Porta la partita fino all'istante t: conta solo se intanto il tempo è finito. */
export const advance = (play: Play, t: number): Play =>
  play.over || t < play.end ? play : { ...play, over: { why: 'tempo', at: play.end } }

/** Si prova un biglietto; null = non si può. */
export function pick(data: TicketData, play: Play, [at, ticket]: Pick): Play | null {
  const level = data.levels[play.level]
  if (!level?.tickets[ticket] || play.over || at < play.free || at >= play.end) return null
  if (play.tried.some((one) => one.ticket === ticket)) return null
  const tries = triesOf(level, play.tried) + 1
  if (ticket !== level.secret) {
    const tried = [...play.tried, { ticket, hits: hitsOf(level.tickets[ticket], level.tickets[level.secret]!) }]
    return { ...play, tried, free: at + PAUSE_MS, over: tries >= TRIES ? { why: 'prove', at } : null }
  }
  const ms = at - play.start
  const coins = coinsOf(level, tries, ms)
  const done = { ...play, won: [...play.won, { level: play.level, ms, tries, coins }], coins: play.coins + coins }
  const next = data.levels[play.level + 1]
  if (!next) return { ...done, over: { why: 'finito', at } }
  const start = at + NEXT_MS + (tries > 1 ? (data.lookMs ?? 0) : 0)
  return { ...done, level: play.level + 1, start, free: start, end: start + next.limitMs, tried: clueOf(next) }
}

/** Rifà tutta la partita; se si ferma prima, è finito il tempo. null = mosse che non tornano. */
export function replay(data: TicketData, { picks }: TicketMove): Play | null {
  let play: Play | null = opening(data)
  for (const one of picks) {
    play = pick(data, play, one)
    if (!play) return null
  }
  return advance(play, Infinity)
}

const timeOf = (play: Play) => play.won.reduce((sum, one) => sum + one.ms, 0)
/** Più di così una partita non può durare: con un po' di margine. */
export const TICKET_LIMIT_MS = 15 * 60_000

export function countTickets(data: TicketData, move: TicketMove) {
  const end = replay(data, move)
  // A parità di gettoni vince chi ha trovato i biglietti in meno tempo.
  return end && { score: end.coins, tiebreak: end.won.length ? Math.max(0, TICKET_LIMIT_MS - timeOf(end)) : 0 }
}
/** Le mosse tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export const acceptableTickets = (data: TicketData, move: TicketMove, elapsedMs: number) =>
  !!replay(data, move) && (move.picks.at(-1)?.[0] ?? 0) <= elapsedMs + 1_500

export const ticketMoveSchema = z.strictObject({
  picks: z.array(z.tuple([z.number().int().min(0).max(TICKET_LIMIT_MS), z.number().int().min(0).max(11)])).max(LEVELS * TRIES),
})

export const TICKET_ACCURACY: AccuracyCurve = [
  [0, 0],
  [130, 25],
  [380, 52],
  [700, 78],
  [1_200, 100],
]
export const ticketAccuracy = (coins: number) => curveAccuracy(TICKET_ACCURACY, coins)

// ---------------------------------------------------------------- Come nasce un livello

type Random = () => number
const shuffled = (list: number[], random: Random) => {
  const out = [...list]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

type Deal = { tickets: number[][]; secret: number }
/** I biglietti che tornano con quello che si sa dell'indizio: il vincente è uno di questi. */
export const possible = ({ tickets, secret }: Deal, clue: number) =>
  tickets.flatMap((one, i) => (i !== clue && hitsOf(one, tickets[clue]!) === hitsOf(tickets[secret]!, tickets[clue]!) ? [i] : []))

/** Quante prove servono, nel caso più sfortunato, a chi prova sempre un biglietto ancora possibile. */
export function longest(level: Deal, left: number[]): number {
  const { tickets, secret } = level
  let most = 1
  for (const one of left) {
    if (one === secret) continue
    const hits = hitsOf(tickets[one]!, tickets[secret]!)
    const next = left.filter((other) => other !== one && hitsOf(tickets[other]!, tickets[one]!) === hits)
    most = Math.max(most, 1 + longest(level, next))
  }
  return most
}

/** Quanti gruppi di biglietti si guardano, al massimo, prima di accontentarsi. */
const LOOKS = 200
/**
 * Un livello che non dipende dalla fortuna: l'indizio ha almeno due figure giuste, e chi da lì in poi ragiona bene trova
 * il vincente con una prova di scorta, qualunque biglietto scelga.
 */
export function generateLevel(n: number, random: Random = Math.random): TicketLevel {
  const plan = planOf(n)
  const figures = shuffled(Array.from({ length: SYMBOLS }, (_, i) => i), random).slice(0, plan.figures) // prettier-ignore
  let best: { tickets: number[][]; secret: number; clue: number; off: number } | null = null
  for (let look = 0; look < LOOKS && best?.off !== 0; look++) {
    // Il vincente, l'indizio con due figure (o tre) al posto giusto, e altri a caso.
    const winner = shuffled(figures, random)
    const clue = [...winner]
    const [i, j, k] = shuffled(winner.map((_, at) => at), random) as [number, number, number] // prettier-ignore
    ;[clue[i], clue[j]] = [clue[j]!, clue[i]!]
    if (figures.length > 4 && random() < 0.6) [clue[j], clue[k]] = [clue[k]!, clue[j]!]
    const seen = new Map([winner, clue].map((one) => [one.join(), one]))
    for (let more = 0; seen.size < plan.tickets && more < 400; more++) {
      const ticket = shuffled(figures, random)
      seen.set(ticket.join(), ticket)
    }
    // Se il caso non aiuta, si completa scambiando due figure nei biglietti che ci sono già.
    for (const ticket of seen.values()) {
      for (let at = 1; at < ticket.length && seen.size < plan.tickets; at++) {
        const other = [...ticket]
        ;[other[0], other[at]] = [other[at]!, other[0]!]
        seen.set(other.join(), other)
      }
    }
    const order = shuffled([...seen.values()].map((_, at) => at), random) // prettier-ignore
    const level = { tickets: order.map((at) => [...seen.values()][at]!), secret: order.indexOf(0) }
    const known = order.indexOf(1)
    const left = possible(level, known)
    const off = Math.abs(left.length - plan.maybe) + 10 * Math.max(0, longest(level, left) - (TRIES - 1))
    if (!best || off < best.off) best = { ...level, clue: known, off }
  }
  const { tickets, secret, clue } = best!
  return { tickets, secret, clue, limitMs: plan.limitMs }
}
export const generateTicketData = (random: Random = Math.random): TicketData => ({
  levels: Array.from({ length: LEVELS }, (_, n) => generateLevel(n, random)),
  lookMs: LOOK_MS,
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

type Skill = {
  /** Quanto ci mette a confrontare due biglietti. */
  look?: number
  /** Quanto spesso sbaglia a contare le figure al posto giusto. */
  slip?: number
  random?: Random
}
/** Prova un biglietto ancora possibile, e scarta quelli che non tornano con quello che ha visto. */
export function playTickets(data: TicketData, { look = 900, slip = 0.06, random = Math.random }: Skill = {}): TicketMove {
  const picks: Pick[] = []
  let play = opening(data)
  let left: number[] = []
  while (!play.over) {
    const level = data.levels[play.level]!
    const last = play.tried.at(-1)
    let think = 700
    if (!triesOf(level, play.tried)) left = level.tickets.map((_, i) => i)
    if (last) {
      left = left.filter((i) => i !== last.ticket)
      think += left.length * look * (level.tickets[0]!.length / 4)
      const good = left.filter((i) => (hitsOf(level.tickets[i]!, level.tickets[last.ticket]!) === last.hits) !== random() < slip)
      if (good.length) left = good
    }
    const one: Pick = [play.free + Math.round(think * (0.8 + 0.4 * random())), left[Math.floor(random() * left.length)]!]
    const next = pick(data, play, one)
    if (!next) break
    picks.push(one)
    play = next
  }
  return { picks }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const sampleTicketMoves = (data: TicketData): TicketMove[] => [
  playTickets(data, { look: 500, slip: 0.01 }),
  playTickets(data),
  playTickets(data, { look: 1_300, slip: 0.12 }),
  { picks: [[START_MS + 1_000, data.levels[0]!.tickets.findIndex((_, i) => i !== data.levels[0]!.secret && i !== data.levels[0]!.clue)]] },
  { picks: [] },
]
