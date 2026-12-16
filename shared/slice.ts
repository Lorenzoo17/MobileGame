import { z } from 'zod'

/*
 * La fetta perfetta: tre dolci, un taglio dritto per ciascuno, ognuno con il suo tempo.
 * Qui c'è tutto quello che serve sia al telefono (disegnare e mostrare le fette) sia al server (ricalcolare lo scarto).
 * Il tavolo è un quadrato 100 × 100 con il dolce al centro; un taglio è la retta che passa per due punti.
 */

export type Point = { x: number; y: number }
export type Cut = { a: Point; b: Point }
/** Quanto vuole l'invitato, come frazione: [1, 3] = un terzo, [37, 100] = il 37%. */
export type Portion = [number, number]

export type Cake =
  /** Tonda: la più facile. */
  | { kind: 'torta'; portion: Portion }
  /** Quadrata e girata di qualche grado: i lati non aiutano a misurare. */
  | { kind: 'crostata'; portion: Portion; angle: number }
  /** Con il buco, anche fuori centro: il buco non conta. */
  | {
      kind: 'ciambella'
      portion: Portion
      hole: { x: number; y: number; r: number }
    }

export type CakeKind = Cake['kind']
/** I dolci del giorno, dal più facile al più difficile. */
export type SliceData = { cakes: Cake[] }
/** Un taglio per dolce; null = tempo finito prima di aver disegnato un taglio valido. */
export type SliceMove = { cuts: (Cut | null)[] }

export const CENTER: Point = { x: 50, y: 50 }
export const CAKE_RADIUS = 40
export const SQUARE_HALF = 31
/** Un taglio più corto di così è un tocco, non un taglio. */
export const MIN_CUT = 4
const ORDER: CakeKind[] = ['torta', 'crostata', 'ciambella']
/** Il tempo per ogni dolce: più il dolce è difficile, meno ce n'è. */
export const SLICE_LIMITS_MS = [20_000, 15_000, 12_000]

const coordinate = z.number().min(-50).max(150)
const point = z.strictObject({ x: coordinate, y: coordinate })
export const cutSchema = z.strictObject({ a: point, b: point }).nullable()
export const sliceMoveSchema = z.strictObject({
  cuts: z.array(cutSchema).length(ORDER.length),
})

// ——— Geometria ———

/** Il cerchio come poligono fitto: telefono e server usano lo stesso, quindi lo stesso numero. */
const circle = ({ x, y }: Point, r: number, sides = 360): Point[] =>
  Array.from({ length: sides }, (_, i) => {
    const t = (2 * Math.PI * i) / sides
    return { x: x + r * Math.cos(t), y: y + r * Math.sin(t) }
  })

const rotate = ({ x, y }: Point, degrees: number): Point => {
  const t = (degrees * Math.PI) / 180
  const dx = x - CENTER.x
  const dy = y - CENTER.y
  return {
    x: CENTER.x + dx * Math.cos(t) - dy * Math.sin(t),
    y: CENTER.y + dx * Math.sin(t) + dy * Math.cos(t),
  }
}

/** Il bordo del dolce e, per la ciambella, quello del buco. */
export function outlineOf(cake: Cake): {
  outer: Point[]
  hole: Point[] | null
} {
  switch (cake.kind) {
    case 'torta':
      return { outer: circle(CENTER, CAKE_RADIUS), hole: null }
    case 'crostata': {
      const h = SQUARE_HALF
      const corners = [
        { x: CENTER.x - h, y: CENTER.y - h },
        { x: CENTER.x + h, y: CENTER.y - h },
        { x: CENTER.x + h, y: CENTER.y + h },
        { x: CENTER.x - h, y: CENTER.y + h },
      ]
      return { outer: corners.map((p) => rotate(p, cake.angle)), hole: null }
    }
    case 'ciambella':
      return {
        outer: circle(CENTER, CAKE_RADIUS),
        hole: circle(cake.hole, cake.hole.r),
      }
  }
}

export const area = (polygon: Point[]) =>
  Math.abs(
    polygon.reduce((sum, p, i) => {
      const q = polygon[(i + 1) % polygon.length]!
      return sum + p.x * q.y - q.x * p.y
    }, 0),
  ) / 2

/** Da che parte del taglio sta il punto: positivo a sinistra, negativo a destra. */
const side = ({ a, b }: Cut, p: Point) => (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)

/** La parte del poligono a sinistra del taglio (a destra se right). */
export function clip(polygon: Point[], cut: Cut, right = false): Point[] {
  const sign = right ? -1 : 1
  const out: Point[] = []
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!
    const sp = sign * side(cut, p)
    const sq = sign * side(cut, q)
    if (sp >= 0) out.push(p)
    if (sp >= 0 !== sq >= 0) {
      const t = sp / (sp - sq)
      out.push({ x: p.x + t * (q.x - p.x), y: p.y + t * (q.y - p.y) })
    }
  })
  return out
}

const length = ({ a, b }: Cut) => Math.hypot(b.x - a.x, b.y - a.y)

/** Che parte del dolce, in percentuale, sta a sinistra del taglio. Il buco non conta. */
export function shareOf(cake: Cake, cut: Cut): number {
  const { outer, hole } = outlineOf(cake)
  const total = area(outer) - (hole ? area(hole) : 0)
  const left = area(clip(outer, cut)) - (hole ? area(clip(hole, cut)) : 0)
  return (100 * left) / total
}

/** Un taglio valido è abbastanza lungo e divide davvero il dolce in due. */
export function divides(cake: Cake, cut: Cut): boolean {
  if (length(cut) < MIN_CUT) return false
  const share = shareOf(cake, cut)
  return share > 0.01 && share < 99.99
}

export const targetOf = ({ portion: [n, d] }: Cake) => (100 * n) / d

/**
 * Lo scarto dalla richiesta in decimi di punto percentuale, in più o in meno.
 * Vale la fetta più vicina alla richiesta: non importa da che parte si comincia il taglio.
 */
export function errorOf(cake: Cake, cut: Cut): number {
  const share = shareOf(cake, cut)
  const target = targetOf(cake)
  return Math.round(10 * Math.min(Math.abs(share - target), Math.abs(100 - share - target)))
}

/** La fetta dell'invitato: la parte più vicina alla richiesta, in percentuale. */
export function pieceOf(cake: Cake, cut: Cut): { share: number; right: boolean } {
  const share = shareOf(cake, cut)
  const target = targetOf(cake)
  return Math.abs(share - target) <= Math.abs(100 - share - target) ? { share, right: false } : { share: 100 - share, right: true }
}

/** Un taglio che si può accettare: quello vuoto (tempo finito) o uno che divide il dolce. */
export const acceptable = (cake: Cake, cut: Cut | null) => cut === null || divides(cake, cut)

/** Gli scarti dei tre tagli (in decimi), o null se un taglio non divide il suo dolce. Senza taglio, lo scarto massimo. */
export function cutErrors(data: SliceData, cuts: (Cut | null)[]): number[] | null {
  if (cuts.length !== data.cakes.length) return null
  if (data.cakes.some((cake, i) => !acceptable(cake, cuts[i]!))) return null
  return data.cakes.map((cake, i) => {
    const cut = cuts[i]
    return cut ? errorOf(cake, cut) : WORST_CUT
  })
}

/**
 * Nel database punteggio e spareggio non sono mai negativi, e più alto è meglio: si parte da qui
 * e si scende di uno per ogni decimo di scarto. Un taglio sbaglia al massimo di 50 punti, cioè 500 decimi.
 */
export const WORST_CUT = 500
export const SLICE_SCORE_BASE = WORST_CUT * ORDER.length
/** Lo scarto totale, in decimi, da un punteggio della Fetta. */
export const totalErrorOf = (score: number) => SLICE_SCORE_BASE - score
/** Lo scarto del taglio peggiore, in decimi, dallo spareggio. */
export const worstErrorOf = (tiebreak: number) => WORST_CUT - tiebreak

/**
 * Precisione: 100 solo con tre tagli perfetti (scarto zero dappertutto).
 * Poi scende di 4 per ogni punto di scarto medio: 2,5 punti di media = 90, 25 punti = 0.
 */
export function sliceAccuracy(totalTenths: number, cakes: number = ORDER.length): number {
  if (totalTenths <= 0) return 100
  const average = totalTenths / 10 / cakes
  return Math.max(0, Math.min(99, Math.round(100 - 4 * average)))
}

// ——— Sfide ———

/**
 * Le richieste diventano più difficili da un dolce all'altro: prima frazioni facili da immaginare,
 * poi decimi, infine una percentuale qualunque. Possono essere più o meno di metà.
 */
const PORTIONS: Record<CakeKind, (random: () => number) => Portion> = {
  torta: (random) =>
    pickFrom(random, [
      [1, 4],
      [1, 3],
      [2, 3],
      [3, 4],
      [3, 8],
      [5, 8],
    ]),
  crostata: (random) => [pickFrom(random, [2, 3, 4, 6, 7, 8]), 10],
  ciambella: (random) => {
    // Da 12 a 88, mai un multiplo di 5: niente numeri tondi.
    const n = 12 + Math.floor(random() * 77)
    return [n % 5 === 0 ? n + 1 : n, 100]
  },
}

const pickFrom = <T>(random: () => number, list: T[]) => list[Math.floor(random() * list.length)]!

const oneDecimal = (n: number) => Math.round(n * 10) / 10

/** Tre dolci a caso, sempre nello stesso ordine di difficoltà. Serve anche alla prova libera. */
export function generateSliceData(random: () => number = Math.random): SliceData {
  const angle = oneDecimal((12 + random() * 26) * (random() < 0.5 ? -1 : 1))
  const r = oneDecimal(13 + random() * 5)
  const t = random() * 2 * Math.PI
  const distance = 4 + random() * 6
  return {
    cakes: [
      { kind: 'torta', portion: PORTIONS.torta(random) },
      { kind: 'crostata', portion: PORTIONS.crostata(random), angle },
      {
        kind: 'ciambella',
        portion: PORTIONS.ciambella(random),
        hole: {
          x: oneDecimal(CENTER.x + distance * Math.cos(t)),
          y: oneDecimal(CENTER.y + distance * Math.sin(t)),
          r,
        },
      },
    ],
  }
}

/** Il taglio con questa inclinazione che dà esattamente la fetta richiesta, spostato di shift. */
export function idealCut(cake: Cake, degrees: number, shift = 0): Cut {
  const t = (degrees * Math.PI) / 180
  const dir = { x: Math.cos(t), y: Math.sin(t) }
  const normal = { x: -dir.y, y: dir.x }
  const at = (offset: number): Cut => {
    const p = {
      x: CENTER.x + normal.x * offset,
      y: CENTER.y + normal.y * offset,
    }
    return {
      a: { x: p.x - 30 * dir.x, y: p.y - 30 * dir.y },
      b: { x: p.x + 30 * dir.x, y: p.y + 30 * dir.y },
    }
  }
  // Spostando il taglio verso la normale, la parte a sinistra si restringe: si cerca a metà.
  const target = targetOf(cake)
  let low = -CAKE_RADIUS
  let high = CAKE_RADIUS
  for (let i = 0; i < 60; i++) {
    const mid = (low + high) / 2
    if (shareOf(cake, at(mid)) > target) low = mid
    else high = mid
  }
  return at((low + high) / 2 + shift)
}

const DEGREES = [20, 75, 140]

/** Alcune partite valide, dalla perfetta a quelle più storte, e una con il tempo finito: per i test e i dati di prova. */
export const sampleSliceMoves = (data: SliceData): SliceMove[] => [
  ...[0, 0.5, 1.5, 3, 5].map((shift) => ({
    cuts: data.cakes.map((cake, i) => idealCut(cake, DEGREES[i]!, (shift * (i + 1)) / 2)),
  })),
  {
    cuts: data.cakes.map((cake, i) => (i === 2 ? null : idealCut(cake, DEGREES[i]!, 2))),
  },
]

// ——— Parole ———

const NUMBERS = ['zero', 'un', 'due', 'tre', 'quattro', 'cinque', 'sei', 'sette']
const PARTS: Record<number, [string, string]> = {
  2: ['mezzo', 'mezzi'],
  3: ['terzo', 'terzi'],
  4: ['quarto', 'quarti'],
  5: ['quinto', 'quinti'],
  8: ['ottavo', 'ottavi'],
  10: ['decimo', 'decimi'],
}

/** Le richieste in percentuale (decimi e centesimi) si leggono così; le frazioni a parole. */
export const isPercent = ([, d]: Portion) => d === 10 || d === 100

/** [1, 3] → "un terzo", [3, 8] → "tre ottavi", [7, 10] → "il 70%", [37, 100] → "il 37%". */
export function portionName([n, d]: Portion): string {
  if (isPercent([n, d])) return `il ${(100 * n) / d}%`
  const [one, many] = PARTS[d] ?? [`${d}°`, `${d}°`]
  return `${NUMBERS[n] ?? n} ${n === 1 ? one : many}`
}

export const CAKE_NAMES: Record<CakeKind, { name: string; of: string }> = {
  torta: { name: 'Torta', of: 'della torta' },
  crostata: { name: 'Crostata', of: 'della crostata' },
  ciambella: { name: 'Ciambella', of: 'della ciambella' },
}
