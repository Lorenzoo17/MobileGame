import { z } from 'zod'
import { accuracyOf } from './games.ts'

/*
 * La valigia dei premi: cinque pezzi, ognuno con il suo valore, in una valigia dove non entrano tutti.
 * Si sceglie quali portare e come incastrarli. Il massimo del giorno è la combinazione migliore possibile.
 */

export const COLS = 5
export const ROWS = 4
export const CELLS = COLS * ROWS
export const SUITCASE_LIMIT_MS = 60_000

export type Cell = [x: number, y: number]
export type Piece = { cells: Cell[]; value: number }
export type SuitcaseData = { pieces: Piece[] }
/** Un pezzo nella valigia: quale, quanti quarti di giro, e l'angolo in alto a sinistra. */
export type Placement = { piece: number; rot: number; x: number; y: number }
export type SuitcaseMove = { placements: Placement[] }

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

/** Le caselle occupate da un pezzo messo lì; null se esce dalla valigia. */
export function cellsOf(data: SuitcaseData, p: Placement): Cell[] | null {
  const piece = data.pieces[p.piece]
  if (!piece) return null
  const cells = rotated(piece.cells, p.rot).map(([x, y]) => [x + p.x, y + p.y] as Cell)
  return cells.every(([x, y]) => x >= 0 && y >= 0 && x < COLS && y < ROWS) ? cells : null
}

/** La valigia come la lascia il giocatore: null se due pezzi si sovrappongono, escono o si ripetono. */
export function packed(data: SuitcaseData, placements: Placement[]) {
  const taken = new Set<number>()
  const used = new Set<number>()
  for (const p of placements) {
    if (used.has(p.piece)) return null
    used.add(p.piece)
    const cells = cellsOf(data, p)
    if (!cells) return null
    for (const [x, y] of cells) {
      if (taken.has(y * COLS + x)) return null
      taken.add(y * COLS + x)
    }
  }
  const value = placements.reduce((sum, p) => sum + data.pieces[p.piece]!.value, 0)
  return { value, free: CELLS - taken.size }
}

/** Il valore portato; a parità, più caselle libere. */
export function countSuitcase(data: SuitcaseData, move: SuitcaseMove) {
  const result = packed(data, move.placements)
  return result && { score: result.value, tiebreak: result.free }
}

/** Tutti i modi di mettere un pezzo nella valigia, come maschere di bit (senza ripetere le rotazioni uguali). */
function masksOf(piece: Piece, index: number) {
  const seen = new Map<number, Placement>()
  for (let rot = 0; rot < 4; rot++) {
    const { w, h } = sizeOf(rotated(piece.cells, rot))
    for (let y = 0; y + h <= ROWS; y++)
      for (let x = 0; x + w <= COLS; x++) {
        const p = { piece: index, rot, x, y }
        let mask = 0
        for (const [cx, cy] of rotated(piece.cells, rot)) mask |= 1 << ((cy + y) * COLS + cx + x)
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
export function bestSuitcase(data: SuitcaseData): { value: number; free: number; placements: Placement[] } {
  const all = data.pieces.map((piece, i) => masksOf(piece, i))
  let best = { value: 0, free: CELLS, placements: [] as Placement[] }
  for (let subset = 1; subset < 1 << data.pieces.length; subset++) {
    const chosen = data.pieces.flatMap((_, i) => (subset & (1 << i) ? [i] : []))
    const area = chosen.reduce((sum, i) => sum + data.pieces[i]!.cells.length, 0)
    const value = chosen.reduce((sum, i) => sum + data.pieces[i]!.value, 0)
    const free = CELLS - area
    if (free < 0 || value < best.value || (value === best.value && free <= best.free)) continue
    // I pezzi grandi prima: si scarta prima chi non entra.
    const order = [...chosen].sort((a, b) => all[a]!.length - all[b]!.length)
    const placements = pack(order.map((i) => all[i]!))
    if (placements) best = { value, free, placements }
  }
  return best
}

export const suitcaseAccuracy = (score: number, best: number) => accuracyOf(score, best)

export const placementSchema = z.strictObject({
  piece: z.number().int().min(0).max(4),
  rot: z.number().int().min(0).max(3),
  x: z
    .number()
    .int()
    .min(0)
    .max(COLS - 1),
  y: z
    .number()
    .int()
    .min(0)
    .max(ROWS - 1),
})
export const placementsSchema = z.array(placementSchema).max(5)
export const suitcaseMoveSchema = z.strictObject({ placements: placementsSchema })

/**
 * I premi del giorno: cinque forme diverse che insieme occupano più della valigia, con valori che non
 * seguono solo la grandezza. Si scartano i giorni troppo facili: deve restare fuori almeno un pezzo,
 * e la valigia migliore deve avere almeno tre pezzi.
 */
export function generateSuitcaseData(random: () => number = Math.random, count = 5): SuitcaseData {
  for (;;) {
    const shapes = [...SHAPES.keys()].sort(() => random() - 0.5).slice(0, count)
    const area = shapes.reduce((sum, s) => sum + SHAPES[s]!.length, 0)
    // Con cinque pezzi ne resta fuori almeno uno; nella prova, con quattro, la valigia è quasi giusta.
    const [low, high] = count === 5 ? [CELLS + 2, CELLS + 7] : [CELLS - 4, CELLS + 4]
    if (area < low || area > high) continue
    const pieces = shapes.map((s) => {
      const cells = SHAPES[s]!
      const value = Math.max(2, Math.min(9, Math.round(cells.length * (0.9 + random()))))
      return { cells, value }
    })
    const data = { pieces }
    const best = bestSuitcase(data)
    if (best.placements.length >= 3 && best.placements.length < pieces.length) return data
  }
}

export const sampleSuitcaseMoves = (data: SuitcaseData): SuitcaseMove[] => {
  const best = bestSuitcase(data)
  const one = best.placements.slice(0, 1)
  return [{ placements: best.placements }, { placements: best.placements.slice(0, -1) }, { placements: one }, { placements: [] }]
}
