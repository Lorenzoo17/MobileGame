import { z } from 'zod'
import { accuracyOf } from './games.ts'

/*
 * La valigia dei premi: tre valigie una dopo l'altra, sempre più grandi e con più pezzi. In ognuna non entrano
 * tutti i pezzi: si sceglie quali portare e come incastrarli, e si chiude presto, perché anche il tempo vale.
 * Punti di una valigia: il valore portato per 10, più un punto per ogni secondo rimasto quando la chiudi.
 */

export const POINTS_PER_VALUE = 10

export type Cell = [x: number, y: number]
export type Piece = { cells: Cell[]; value: number }
/** Una valigia: quante caselle e i pezzi sul banco. */
export type Box = { cols: number; rows: number; pieces: Piece[] }
export type SuitcaseData = { levels: Box[] }
/** Un pezzo nella valigia: quale, quanti quarti di giro, e l'angolo in alto a sinistra. */
export type Placement = { piece: number; rot: number; x: number; y: number }
/** Una valigia chiusa: i pezzi dentro e dopo quanti millisecondi è stata chiusa (lo scrive il server). */
export type Packing = { placements: Placement[]; ms: number }
export type SuitcaseMove = { levels: Packing[] }

/**
 * Le tre valigie: misure, pezzi sul banco, quante caselle in più dei posti hanno i pezzi insieme, tempo.
 * Attenzione: le forme vanno da 3 a 5 caselle, e i pezzi devono poter superare la valigia (o il generatore non finisce).
 */
export const SUITCASE_LEVELS = [
  { cols: 4, rows: 4, count: 4, extra: [2, 6], limitMs: 40_000 },
  { cols: 5, rows: 4, count: 5, extra: [2, 7], limitMs: 55_000 },
  { cols: 6, rows: 4, count: 6, extra: [2, 4], limitMs: 70_000 },
] as const
export const SUITCASE_LIMITS_MS = SUITCASE_LEVELS.map((l) => l.limitMs)
const MAX_PIECES = 6

/** Le forme possibili, dalla più piccola. */
export const SHAPES: Cell[][] = [
  [
    [0, 0],
    [1, 0],
    [2, 0],
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
  ],
  [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1],
    [0, 2],
  ],
  [
    [0, 0],
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1],
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1],
    [1, 2],
  ],
  [
    [0, 0],
    [0, 1],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
]

/** Il pezzo girato di un quarto di giro alla volta, in senso orario, rimesso con l'angolo in (0, 0). */
export function rotated(cells: Cell[], rot: number): Cell[] {
  let out = cells.map(([x, y]) => [x, y] as Cell)
  for (let i = 0; i < ((rot % 4) + 4) % 4; i++) out = out.map(([x, y]) => [-y, x] as Cell)
  const minX = Math.min(...out.map(([x]) => x))
  const minY = Math.min(...out.map(([, y]) => y))
  return out.map(([x, y]) => [x - minX, y - minY] as Cell).sort((a, b) => a[1] - b[1] || a[0] - b[0])
}

export const sizeOf = (cells: Cell[]) => ({ w: Math.max(...cells.map(([x]) => x)) + 1, h: Math.max(...cells.map(([, y]) => y)) + 1 })
export const cellsIn = (box: Box) => box.cols * box.rows

/** Le caselle occupate da un pezzo messo lì; null se esce dalla valigia. */
export function cellsOf(box: Box, p: Placement): Cell[] | null {
  const piece = box.pieces[p.piece]
  if (!piece) return null
  const cells = rotated(piece.cells, p.rot).map(([x, y]) => [x + p.x, y + p.y] as Cell)
  return cells.every(([x, y]) => x >= 0 && y >= 0 && x < box.cols && y < box.rows) ? cells : null
}

/** La valigia come la lascia il giocatore: null se due pezzi si sovrappongono, escono o si ripetono. */
export function packed(box: Box, placements: Placement[]) {
  const taken = new Set<number>()
  const used = new Set<number>()
  for (const p of placements) {
    if (used.has(p.piece)) return null
    used.add(p.piece)
    const cells = cellsOf(box, p)
    if (!cells) return null
    for (const [x, y] of cells) {
      if (taken.has(y * box.cols + x)) return null
      taken.add(y * box.cols + x)
    }
  }
  const value = placements.reduce((sum, p) => sum + box.pieces[p.piece]!.value, 0)
  return { value, free: cellsIn(box) - taken.size }
}

/** I secondi interi rimasti alla chiusura: valgono solo se nella valigia c'è almeno un pezzo. */
export function secondsLeft(limitMs: number, packing: Packing) {
  if (packing.placements.length === 0) return 0
  return Math.max(0, Math.floor((limitMs - packing.ms) / 1000))
}

/** I punti di una valigia: valore per 10 più i secondi rimasti. null se i pezzi non stanno così. */
export function pointsOf(box: Box, limitMs: number, packing: Packing) {
  const result = packed(box, packing.placements)
  if (!result) return null
  const seconds = secondsLeft(limitMs, packing)
  return { value: result.value, seconds, points: result.value * POINTS_PER_VALUE + seconds }
}

/**
 * Le sfide nate prima dei tre livelli avevano una valigia sola, 5 per 4, da 60 secondi: per i risultati
 * dei giorni passati si leggono come una partita di un livello.
 */
export const levelsOf = (data: SuitcaseData | { pieces: Piece[] }): Box[] =>
  'levels' in data ? data.levels : [{ cols: 5, rows: 4, pieces: data.pieces }]
export const packingsOf = (move: SuitcaseMove | { placements: Placement[] }): Packing[] =>
  'levels' in move ? move.levels : [{ placements: move.placements, ms: 60_000 }]
const limitOf = (data: SuitcaseData, level: number) => ('levels' in data ? SUITCASE_LIMITS_MS[level]! : 60_000)

/** La somma delle tre valigie; a parità vince chi ha chiuso prima (i millisecondi rimasti, con almeno un pezzo). */
export function countSuitcase(data: SuitcaseData, move: SuitcaseMove) {
  const boxes = levelsOf(data)
  const packings = packingsOf(move)
  if (packings.length > boxes.length) return null
  let score = 0
  let tiebreak = 0
  for (const [i, packing] of packings.entries()) {
    const limitMs = limitOf(data, i)
    const result = pointsOf(boxes[i]!, limitMs, packing)
    if (!result) return null
    score += result.points
    if (packing.placements.length > 0) tiebreak += Math.max(0, limitMs - packing.ms)
  }
  return { score, tiebreak }
}

/** Tutti i modi di mettere un pezzo nella valigia, come maschere di bit (senza ripetere le rotazioni uguali). */
function masksOf(box: Box, piece: Piece, index: number) {
  const seen = new Map<number, Placement>()
  for (let rot = 0; rot < 4; rot++) {
    const cells = rotated(piece.cells, rot)
    const { w, h } = sizeOf(cells)
    for (let y = 0; y + h <= box.rows; y++)
      for (let x = 0; x + w <= box.cols; x++) {
        const p = { piece: index, rot, x, y }
        let mask = 0
        for (const [cx, cy] of cells) mask |= 1 << ((cy + y) * box.cols + cx + x)
        if (!seen.has(mask)) seen.set(mask, p)
      }
  }
  return [...seen.entries()].map(([mask, p]) => ({ mask, p }))
}

/** Si possono mettere tutti questi pezzi insieme? Se sì, come. */
function pack(options: { mask: number; p: Placement }[][], taken = 0, at = 0): Placement[] | null {
  if (at === options.length) return []
  for (const { mask, p } of options[at]!) {
    if (mask & taken) continue
    const rest = pack(options, taken | mask, at + 1)
    if (rest) return [p, ...rest]
  }
  return null
}

/** La combinazione migliore: il valore più alto che entra, e a parità quella con più caselle libere. */
export function bestSuitcase(box: Box): { value: number; free: number; placements: Placement[] } {
  const all = box.pieces.map((piece, i) => masksOf(box, piece, i))
  const cells = cellsIn(box)
  let best = { value: 0, free: cells, placements: [] as Placement[] }
  for (let subset = 1; subset < 1 << box.pieces.length; subset++) {
    const chosen = box.pieces.flatMap((_, i) => (subset & (1 << i) ? [i] : []))
    const area = chosen.reduce((sum, i) => sum + box.pieces[i]!.cells.length, 0)
    const value = chosen.reduce((sum, i) => sum + box.pieces[i]!.value, 0)
    const free = cells - area
    if (free < 0 || value < best.value || (value === best.value && free <= best.free)) continue
    // I pezzi con meno posti prima: si scarta prima chi non entra.
    const order = [...chosen].sort((a, b) => all[a]!.length - all[b]!.length)
    const placements = pack(order.map((i) => all[i]!))
    if (placements) best = { value, free, placements }
  }
  return best
}

/** La precisione guarda solo il valore: 100 se in tutte e tre le valigie hai portato il massimo. Il tempo non conta. */
export function suitcaseAccuracy(data: SuitcaseData, move: SuitcaseMove) {
  const boxes = levelsOf(data)
  const packings = packingsOf(move)
  const best = boxes.reduce((sum, box) => sum + bestSuitcase(box).value, 0)
  const value = packings.reduce((sum, p, i) => sum + (packed(boxes[i]!, p.placements)?.value ?? 0), 0)
  return accuracyOf(value, best)
}

export const placementSchema = z.strictObject({
  piece: z
    .number()
    .int()
    .min(0)
    .max(MAX_PIECES - 1),
  rot: z.number().int().min(0).max(3),
  x: z.number().int().min(0).max(5),
  y: z.number().int().min(0).max(5),
})
export const packingSchema = z.strictObject({
  placements: z.array(placementSchema).max(MAX_PIECES),
  ms: z
    .number()
    .int()
    .min(0)
    .max(Math.max(...SUITCASE_LIMITS_MS)),
})
export const suitcaseMoveSchema = z.strictObject({ levels: z.array(packingSchema).max(SUITCASE_LEVELS.length) })

/**
 * I pezzi di una valigia: forme diverse che insieme occupano più della valigia, con valori che non seguono
 * solo la grandezza. Deve restare fuori almeno un pezzo, e nella valigia migliore ne entrano almeno due
 * (tre dalla seconda valigia).
 */
export function generateBox(level: number, random: () => number = Math.random): Box {
  const { cols, rows, count, extra } = SUITCASE_LEVELS[level]!
  const cells = cols * rows
  for (;;) {
    const shapes = [...SHAPES.keys()].sort(() => random() - 0.5).slice(0, count)
    const area = shapes.reduce((sum, s) => sum + SHAPES[s]!.length, 0)
    if (area < cells + extra[0] || area > cells + extra[1]) continue
    const pieces = shapes.map((s) => {
      const shape = SHAPES[s]!
      const value = Math.max(2, Math.min(9, Math.round(shape.length * (0.9 + random()))))
      return { cells: shape, value }
    })
    const box = { cols, rows, pieces }
    const best = bestSuitcase(box)
    if (best.placements.length >= Math.min(3, count - 2) && best.placements.length < count) return box
  }
}

export const generateSuitcaseData = (random: () => number = Math.random): SuitcaseData => ({
  levels: SUITCASE_LEVELS.map((_, i) => generateBox(i, random)),
})

/** Alcune partite di prova: la migliore chiusa in fretta, una con un pezzo in meno, una sola valigia piena, una vuota. */
export const sampleSuitcaseMoves = (data: SuitcaseData): SuitcaseMove[] => {
  const bests = data.levels.map((box) => bestSuitcase(box).placements)
  const at = (ms: number[]) => bests.map((placements, i) => ({ placements, ms: ms[i]! }))
  return [
    { levels: at([12_000, 20_000, 30_000]) },
    { levels: bests.map((p, i) => ({ placements: p.slice(0, -1), ms: SUITCASE_LIMITS_MS[i]! - 5_000 })) },
    {
      levels: [
        { placements: bests[0]!, ms: 30_000 },
        ...data.levels.slice(1).map((_, i) => ({ placements: [], ms: SUITCASE_LIMITS_MS[i + 1]! })),
      ],
    },
    { levels: data.levels.map((_, i) => ({ placements: [], ms: SUITCASE_LIMITS_MS[i]! })) },
  ]
}
