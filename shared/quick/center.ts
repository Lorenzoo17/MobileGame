import { z } from 'zod'
import { between, shuffled, sum, type QuickRules } from './common.ts'

/* Dritto al centro: cinque figure, e un mirino da mettere proprio nel mezzo. Il risultato è in percentuale. */

export const SHAPES = 5
/** Il foglio è largo e alto così; ogni figura ci sta tutta. */
export const PAPER = 1_000
/** Lontano dal centro di questa parte della figura vale zero. */
const REACH = 0.5

export type ShapeKind = 'riga' | 'cerchio' | 'rettangolo' | 'ovale' | 'stella' | 'esagono' | 'rombo'
export type Shape = { kind: ShapeKind; x: number; y: number; w: number; h: number; turn: number }
export type CenterData = { shapes: Shape[] }
/** Dove si è messo il mirino in ogni figura. */
export type CenterMove = { points: [number, number][] }

/** Larghezza rispetto all'altezza. */
const LOOKS: Record<ShapeKind, [w: number, h: number]> = {
  riga: [1, 0.05],
  cerchio: [0.8, 0.8],
  rettangolo: [1, 0.52],
  ovale: [1, 0.6],
  stella: [0.95, 0.95],
  esagono: [0.85, 0.85],
  rombo: [1, 0.66],
}

/** La percentuale di una figura, con due decimali. */
export function percentOf(shape: Shape, [x, y]: readonly [number, number]) {
  const size = shape.kind === 'riga' ? shape.w / 2 : (shape.w + shape.h) / 4
  const far = Math.sqrt((x - shape.x) ** 2 + (y - shape.y) ** 2) / (size * REACH)
  return Math.round(Math.max(0, 1 - far) * 10_000) / 100
}

export const centerRules: QuickRules<CenterData, CenterMove> = {
  limitMs: 75_000,
  generate(random = Math.random) {
    const kinds = shuffled(random, Object.keys(LOOKS) as ShapeKind[]).slice(0, SHAPES)
    return {
      shapes: kinds.map((kind) => {
        const [w, h] = LOOKS[kind]
        const size = between(random, 460, 660)
        // Girata, la figura arriva al massimo a mezza diagonale: così resta sempre dentro al foglio.
        const room = Math.min(PAPER / 2 - 20, (size * Math.sqrt(w * w + h * h)) / 2 + 20)
        const at = () => Math.round(between(random, room, PAPER - room))
        return { kind, x: at(), y: at(), w: Math.round(size * w), h: Math.round(size * h), turn: Math.round(between(random, 0, 360)) }
      }),
    }
  },
  schema: z.strictObject({
    points: z.array(z.tuple([z.int().min(0).max(PAPER), z.int().min(0).max(PAPER)])).max(SHAPES),
  }),
  empty: { points: [] },
  count({ shapes }, { points }) {
    const all = shapes.map((shape, i) => (points[i] ? percentOf(shape, points[i]) : 0))
    return { score: Math.round((sum(all) / SHAPES) * 100), tiebreak: Math.round(Math.max(...all) * 100) }
  },
  lasts: () => 0,
  // Il punteggio è già una percentuale: la precisione è quella.
  accuracy: (score) => (score >= 9_950 ? 100 : Math.min(99, Math.floor(score / 100))),
  samples: ({ shapes }) =>
    [2, 12, 60].map((off) => ({ points: shapes.map((s, i): [number, number] => [s.x + off, s.y + (i % 2 ? off : -off)]) })),
}
