import { z } from 'zod'
import { curveAccuracy, type AccuracyCurve } from './endless.ts'

/*
 * Taglia il filo: in cima alla macchina ci sono i pezzi accesi, in basso le prese. Un pezzo lampeggia: bisogna seguire
 * il suo filo fino in fondo e tagliarlo. I fili si incrociano, passano sotto i coperchi e, più avanti, dentro agli
 * interruttori, che da un certo punto si spostano anche da soli. Senza fine: al primo filo sbagliato (o quando la
 * miccia finisce) la bomba di coriandoli scoppia.
 *
 * Si trova sempre il filo giusto guardando bene, mai tirando a indovinare:
 * - sotto un coperchio passano solo fili di colori diversi, quindi chi esce si riconosce dal colore;
 * - un interruttore fa sempre vedere dove manda, e quando si sposta da solo prima lampeggia.
 *
 * Il quadro è fatto di colonne (i posti dei fili) e di file, dall'alto in basso: in ogni fila qualche filo cambia colonna.
 */

/** I pezzi della macchina, in cima ai fili. */
export const PARTS = ['lampadina', 'ventola', 'campana', 'tromba', 'stella', 'sveglia', 'radio', 'robot'] as const
export type Part = (typeof PARTS)[number]
/** Quanti colori di fili e quanti disegni di coperchi ci sono. */
export const COLORS = 6
export const COVERS = 4

/** Due colonne. */
type Pair = [number, number]
export type Lever = {
  /** Sta sulle colonne `at` e `at + 1`. */
  at: number
  /** All'inizio i due fili si scambiano (true) o vanno dritti (false). */
  crossed: boolean
  /** Ogni quanti ms si sposta da solo; 0 = sta fermo. */
  every: number
}
export type Row = {
  /** I fili che in questa fila si scambiano di posto. */
  swaps: Pair[]
  /** Un coperchio sopra lo scambio, da una colonna a un'altra: [da, a, disegno]. */
  cover?: [from: number, to: number, look: number]
  lever?: Lever
}
export type Level = {
  /** I pezzi in cima, uno per filo. */
  parts: Part[]
  /** Quale pezzo bisogna spegnere: la sua colonna, in cima. */
  target: number
  rows: Row[]
  /** Il colore di ogni tratto di filo, nell'ordine di `piecesOf`: dopo un interruttore comincia un tratto nuovo. */
  colors: number[]
  /** Quanto dura la miccia. */
  ms: number
}
export type WiresData = { levels: Level[] }
/** Un taglio: quale presa, e dopo quanti ms dall'inizio del livello. */
export type Cut = [socket: number, ms: number]
export type WiresMove = { cuts: Cut[] }

/** Molti più livelli di quanti se ne riescano a fare. */
export const LEVELS = 40
/** Prima del primo livello la saracinesca si alza. */
export const START_MS = 700
/** Dal taglio giusto al livello dopo. */
export const NEXT_MS = 1_100
/** Chi taglia un attimo dopo che l'interruttore si è spostato ha ragione lo stesso. */
export const GRACE_MS = 180

/** Le novità arrivano una alla volta, e la miccia si accorcia sempre dello stesso poco. */
export function planOf(n: number) {
  return {
    wires: n < 2 ? 4 : n < 8 ? 5 : 6,
    rows: Math.min(6, 3 + Math.floor(n / 4)),
    /** Quante colonne può attraversare un filo in una fila sola. */
    span: n < 2 ? 1 : n < 7 ? 2 : 3,
    /** Quanto spesso in una fila ci sono due scambi. */
    busy: Math.min(1, 0.25 + n * 0.06),
    colors: n < 18 ? 3 : 2,
    covers: n < 3 ? 0 : n < 10 ? 1 : 2,
    levers: n < 5 ? 0 : n < 13 ? 1 : 2,
    /** Quanti interruttori si spostano da soli, e ogni quanto. */
    moving: n < 9 ? 0 : n < 17 ? 1 : 2,
    every: Math.max(1_500, 2_500 - 40 * n),
    ms: 7_600 - 130 * n,
  }
}

/** Il tempo di tutta la partita, se si arrivasse in fondo a ogni miccia. */
export const wiresLimitMs = ({ levels }: WiresData) => START_MS + levels.reduce((sum, level) => sum + level.ms + NEXT_MS, 0) + 3_000

// ---------------------------------------------------------------- Seguire i fili

/** L'interruttore dopo t ms: true = i due fili si scambiano. */
export const crossedAt = ({ crossed, every }: Lever, t: number) => crossed !== (every > 0 && Math.floor(Math.max(0, t) / every) % 2 === 1)

/** Dove finisce, passando una fila, chi sta su una colonna. Funziona uguale nei due versi. */
export function through({ swaps, lever }: Row, column: number, t: number) {
  for (const [a, b] of swaps) {
    if (column === a) return b
    if (column === b) return a
  }
  if (lever && (column === lever.at || column === lever.at + 1) && crossedAt(lever, t)) return 2 * lever.at + 1 - column
  return column
}

/** Le colonne per cui passa la corrente di un pezzo, dalla cima al fondo (una in più delle file). */
export function pathOf({ rows }: Level, from: number, t: number) {
  const path = [from]
  for (const row of rows) path.push(through(row, path.at(-1)!, t))
  return path
}

/** La presa da tagliare in questo momento. */
export const answerAt = (level: Level, t: number) => pathOf(level, level.target, t).at(-1)!

/** Il taglio è giusto: era quella la presa, adesso o appena prima che l'interruttore si spostasse. */
export const isRight = (level: Level, [socket, ms]: Cut) =>
  answerAt(level, ms) === socket || answerAt(level, Math.max(0, ms - GRACE_MS)) === socket

export type Piece = {
  /** Fra quali righe corre: 0 è la cima; in mezzo a una fila (x,5) c'è un interruttore. */
  from: number
  to: number
  /** Le colonne a ogni riga intera che tocca, dalla prima all'ultima. */
  columns: number[]
}
/** I tratti di filo: uno per pezzo in cima, e due nuovi sotto ogni interruttore. */
export function piecesOf(parts: number, rows: Row[]): Piece[] {
  const pieces: Piece[] = Array.from({ length: parts }, (_, i) => ({ from: 0, to: rows.length, columns: [i] }))
  const now = [...pieces]
  for (const [r, row] of rows.entries()) {
    const { lever } = row
    if (lever) {
      for (const column of [lever.at, lever.at + 1]) {
        now[column]!.to = r + 0.5
        const next = { from: r + 0.5, to: rows.length, columns: [column] }
        pieces.push(next)
        now[column] = next
      }
    }
    for (const [a, b] of row.swaps) [now[a], now[b]] = [now[b]!, now[a]!]
    now.forEach((piece, column) => {
      if (piece.from !== r + 0.5) piece.columns.push(column)
    })
  }
  return pieces
}

/** Quale tratto passa su ogni colonna, all'inizio di ogni fila. */
function layout(parts: number, rows: Row[]) {
  const pieces = piecesOf(parts, rows)
  return rows.map((_, r) => {
    const row: number[] = []
    pieces.forEach((piece, n) => {
      if (piece.from <= r && piece.to > r) row[piece.columns[r - Math.ceil(piece.from)]!] = n
    })
    return row
  })
}

// ---------------------------------------------------------------- La partita

/** Quanti livelli superati e quanto tempo risparmiato (ms); null = tagli che non tornano. */
export function replay({ levels }: WiresData, { cuts }: WiresMove) {
  let passed = 0
  let saved = 0
  let used = 0
  for (const [i, cut] of cuts.entries()) {
    const level = levels[i]
    // Dopo un filo sbagliato non si taglia più niente.
    if (!level || passed < i || cut[0] >= level.parts.length || cut[1] > level.ms) return null
    if (!isRight(level, cut)) continue
    passed++
    saved += level.ms - cut[1]
    used += cut[1]
  }
  return { passed, saved, used }
}

/** Il punteggio sono i livelli superati; a parità vince chi ha risparmiato più tempo. */
export function countWires(data: WiresData, move: WiresMove) {
  const end = replay(data, move)
  return end && { score: end.passed, tiebreak: end.saved }
}

/** I tagli tornano e non sono più veloci dell'orologio (con un po' di margine per la rete). */
export function acceptableWires(data: WiresData, move: WiresMove, elapsedMs: number) {
  if (!replay(data, move)) return false
  const needed = move.cuts.reduce((sum, [, ms], i) => sum + ms + (i ? NEXT_MS : START_MS), 0)
  return needed <= elapsedMs + 1_500
}

export const wiresMoveSchema = z.strictObject({
  cuts: z.array(z.tuple([z.number().int().min(0).max(5), z.number().int().min(0).max(10_000)])).max(LEVELS),
})

export const WIRES_ACCURACY: AccuracyCurve = [
  [0, 0],
  [4, 25],
  [9, 60],
  [15, 85],
  [24, 100],
]
export const wiresAccuracy = (levels: number) => curveAccuracy(WIRES_ACCURACY, levels)

// ---------------------------------------------------------------- Come nasce un quadro

type Random = () => number
const int = (random: Random, n: number) => Math.min(n - 1, Math.floor(random() * n))
function shuffled<T>(random: Random, items: readonly T[]) {
  const list = [...items]
  for (let i = list.length - 1; i > 0; i--) {
    const j = int(random, i + 1)
    ;[list[i], list[j]] = [list[j]!, list[i]!]
  }
  return list
}
const overlaps = ([a, b]: Pair, from: number, to: number) => a <= to && b >= from
const same = (p: Pair, q: Pair | undefined) => p[0] === q?.[0] && p[1] === q[1]

export function generateLevel(n: number, random: Random = Math.random): Level {
  const plan = planOf(n)
  const { wires } = plan
  const pairs: Pair[] = []
  for (let a = 0; a < wires; a++) for (let b = a + 1; b < wires && b - a <= plan.span; b++) pairs.push([a, b])
  const target = int(random, wires)

  // Gli interruttori stanno in file diverse, mai nella prima.
  const leverRows = shuffled(
    random,
    Array.from({ length: plan.rows - 1 }, (_, i) => i + 1),
  ).slice(0, plan.levers)
  const rows: Row[] = []
  /** Dov'è adesso il filo da seguire: gli scambi e gli interruttori gli capitano davanti. */
  let now = target
  let last: Pair | undefined
  for (let r = 0; r < plan.rows; r++) {
    const swaps: Pair[] = []
    const row: Row = { swaps }
    const turn = leverRows.indexOf(r)
    if (turn >= 0) {
      const at = Math.max(0, Math.min(wires - 2, now - int(random, 2)))
      row.lever = { at, crossed: random() < 0.5, every: turn < plan.moving ? Math.round(plan.every + 300 * turn) : 0 }
    } else {
      const mine = pairs.filter((p) => p.includes(now) && !same(p, last))
      const others = pairs.filter((p) => !p.includes(now) && !same(p, last))
      // Ogni tanto una fila lascia stare il filo giusto, ma non la prima.
      const from = !mine.length || (r > 0 && random() < 0.2 && others.length) ? others : mine
      swaps.push(from[int(random, from.length)]!)
    }
    if (random() < plan.busy) {
      const { lever } = row
      const free = pairs.filter(
        (p) =>
          !same(p, last) && !swaps.some((s) => s.includes(p[0]) || s.includes(p[1])) && !(lever && overlaps(p, lever.at, lever.at + 1)),
      )
      if (free.length) swaps.push(free[int(random, free.length)]!)
    }
    last = swaps[0]
    now = through(row, now, 0)
    rows.push(row)
  }

  // I colori: quello del filo giusto ce l'ha sempre anche un altro. Si prova qualche volta, per trovare posto ai coperchi.
  const places = layout(wires, rows)
  let best: { colors: number[]; spots: { r: number; from: number; to: number }[] } | null = null
  for (let attempt = 0; attempt < 12 && (best?.spots.length ?? -1) < plan.covers; attempt++) {
    const palette = shuffled(
      random,
      Array.from({ length: COLORS }, (_, i) => i),
    ).slice(0, plan.colors)
    const bag = shuffled(
      random,
      Array.from({ length: wires - 1 }, (_, i) => palette[i % palette.length]!),
    )
    const colors = [...bag.slice(0, target), palette[0]!, ...bag.slice(target)]
    // Dopo un interruttore i due colori sono gli stessi, ma messi a caso: il colore da solo non dice da che parte manda.
    rows.forEach(({ lever }, r) => {
      if (!lever) return
      const pair = [colors[places[r]![lever.at]!]!, colors[places[r]![lever.at + 1]!]!]
      colors.push(...(random() < 0.5 ? pair : pair.reverse()))
    })
    const spots = rows.flatMap(({ swaps, lever }, r) =>
      swaps.flatMap((swap) => {
        const [from, to] = swap
        if (swaps.some((s) => s !== swap && overlaps(s, from, to)) || (lever && overlaps(swap, lever.at, lever.at + 1))) return []
        const under = places[r]!.slice(from, to + 1).map((piece) => colors[piece]!)
        return new Set(under).size === under.length ? [{ r, from, to }] : []
      }),
    )
    // Uno per fila, e prima quelli davanti al filo giusto.
    const path = pathOf({ rows } as Level, target, 0)
    const useful = shuffled(random, spots)
      .sort((a, b) => Number(path[b.r]! >= b.from && path[b.r]! <= b.to) - Number(path[a.r]! >= a.from && path[a.r]! <= a.to))
      .filter((s, i, all) => all.findIndex((o) => o.r === s.r) === i)
      .slice(0, plan.covers)
    if (!best || useful.length > best.spots.length) best = { colors, spots: useful }
  }
  for (const { r, from, to } of best!.spots) rows[r]!.cover = [from, to, int(random, COVERS)]
  return { parts: shuffled(random, PARTS).slice(0, wires), target, rows, colors: best!.colors, ms: plan.ms }
}

export const generateWiresData = (random: Random = Math.random): WiresData => ({
  levels: Array.from({ length: LEVELS }, (_, n) => generateLevel(n, random)),
})

// ---------------------------------------------------------------- Chi gioca per finta, per le prove

/** Quanto ci si mette a seguire il filo di un livello, guardando con calma. */
export function lookMs(level: Level) {
  const path = pathOf(level, level.target, 0)
  return level.rows.reduce((sum, { swaps, cover, lever }, r) => {
    const at = path[r]!
    const met = swaps.some((s) => s.includes(at)) ? 380 : swaps.some(([a, b]) => at > a && at < b) ? 300 : 180
    const hidden = cover && at >= cover[0] && at <= cover[1] ? 300 : 0
    const switched = lever && (at === lever.at || at === lever.at + 1) ? (lever.every ? 900 : 400) : 0
    return sum + met + hidden + switched
  }, 850)
}

type Skill = {
  /** Quanto è lento rispetto a chi guarda con calma, e quanto spesso perde il filo (per ogni secondo che guarda). */
  pace?: number
  slip?: number
  random?: Random
}
/** Segue il filo, ogni tanto sbaglia; se non fa in tempo la miccia finisce. */
export function playWires(data: WiresData, { pace = 1, slip = 0, random = Math.random }: Skill = {}): WiresMove {
  const cuts: Cut[] = []
  for (const level of data.levels) {
    const ms = Math.round(lookMs(level) * pace * (0.85 + 0.3 * random()))
    if (ms > level.ms) break
    const answer = answerAt(level, ms)
    if (random() < (slip * ms) / 1_000) {
      const wrong = level.parts.map((_, i) => i).filter((i) => !isRight(level, [i, ms]))
      cuts.push([wrong[int(random, wrong.length)]!, ms])
      break
    }
    cuts.push([answer, ms])
  }
  return { cuts }
}

/** Alcune partite valide, dalla più lunga alla vuota: per i dati di prova e i test. */
export const sampleWiresMoves = (data: WiresData): WiresMove[] => [
  playWires(data, { pace: 0.8 }),
  playWires(data, { slip: 0.03 }),
  playWires(data, { pace: 1.2, slip: 0.05 }),
  playWires(data, { pace: 1.4, slip: 0.1 }),
  { cuts: [] },
]
