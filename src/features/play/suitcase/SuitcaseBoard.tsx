import type { ReactNode } from 'react'
import { cellsOf, COLS, rotated, ROWS, type Cell, type Placement, type SuitcaseData } from '../../../../shared/suitcase.ts'
import styles from './SuitcaseBoard.module.css'

/** La griglia della valigia, in caselle: tutto il disegno è misurato in caselle. */
export const GX = 1
export const GY = 1.1
export const COLORS = ['#ff8270', '#74ccff', '#ffd43b', '#7bd389', '#c792ea']
const SHADES = ['#c9584a', '#3f8fc4', '#c99a10', '#4fa55a', '#9161bd']

/** La casella più vicina al centro del pezzo: lì si scrive il valore. */
const labelCell = (cells: Cell[]) => {
  const cx = cells.reduce((s, [x]) => s + x, 0) / cells.length
  const cy = cells.reduce((s, [, y]) => s + y, 0) / cells.length
  return cells.reduce((best, c) => (Math.hypot(c[0] - cx, c[1] - cy) < Math.hypot(best[0] - cx, best[1] - cy) ? c : best))
}

type PieceProps = {
  cells: Cell[]
  index: number
  value: number
  x: number
  y: number
  scale?: number
  ghost?: boolean
  /** Nel confronto: true per i pezzi messi altrove, false per quelli uguali (sbiaditi). */
  marked?: boolean
}

/** Un pezzo a blocchetti: ogni casella ha lo spessore sotto, e il valore scritto in mezzo. */
export function PieceShape({ cells, index, value, x, y, scale = 1, ghost = false, marked }: PieceProps) {
  const [lx, ly] = labelCell(cells)
  const s = scale
  return (
    <g className={ghost ? styles.ghost : marked === false ? styles.same : undefined} data-piece={index}>
      {cells.map(([cx, cy]) => (
        <rect
          key={`s${cx}-${cy}`}
          x={x + cx * s + 0.04 * s}
          y={y + cy * s + 0.1 * s}
          width={0.92 * s}
          height={0.92 * s}
          rx={0.16 * s}
          fill={SHADES[index]}
        />
      ))}
      {cells.map(([cx, cy]) => (
        <rect
          key={`t${cx}-${cy}`}
          x={x + cx * s + 0.04 * s}
          y={y + cy * s + 0.02 * s}
          width={0.92 * s}
          height={0.88 * s}
          rx={0.16 * s}
          fill={COLORS[index]}
          className={styles.block}
          strokeWidth={0.04 * s}
        />
      ))}
      <text x={x + (lx + 0.5) * s} y={y + (ly + 0.48) * s} fontSize={0.55 * s} className={styles.value}>
        {value}
      </text>
    </g>
  )
}

/** La valigia aperta vista dall'alto, con lo spessore davanti e il manico. */
export function SuitcaseBody({ children, lid = false }: { children?: ReactNode; lid?: boolean }) {
  return (
    <g>
      <rect x={GX + 1.6} y={GY - 0.85} width={1.8} height={0.6} rx={0.3} className={styles.handle} />
      <rect x={GX - 0.45} y={GY - 0.35} width={COLS + 0.9} height={ROWS + 0.9} rx={0.35} className={styles.side} />
      <rect x={GX - 0.45} y={GY - 0.35} width={COLS + 0.9} height={ROWS + 0.62} rx={0.35} className={styles.case} />
      <rect x={GX - 0.08} y={GY - 0.08} width={COLS + 0.16} height={ROWS + 0.16} rx={0.15} className={styles.lining} />
      {Array.from({ length: COLS * ROWS }, (_, i) => (
        <rect
          key={i}
          x={GX + (i % COLS) + 0.06}
          y={GY + Math.floor(i / COLS) + 0.06}
          width={0.88}
          height={0.88}
          rx={0.12}
          className={styles.slot}
        />
      ))}
      {children}
      <rect
        x={GX - 0.45}
        y={GY - 0.35}
        width={COLS + 0.9}
        height={ROWS + 0.62}
        rx={0.35}
        className={`${styles.lid} ${lid ? styles.lidClosed : ''}`}
      />
    </g>
  )
}

/** I pezzi messi nella valigia. */
export function Placed({ data, placements, marked }: { data: SuitcaseData; placements: Placement[]; marked?: Set<number> }) {
  return (
    <>
      {placements.map((p) => {
        const cells = cellsOf(data, p)
        if (!cells) return null
        return (
          <PieceShape
            key={p.piece}
            index={p.piece}
            value={data.pieces[p.piece]!.value}
            cells={rotated(data.pieces[p.piece]!.cells, p.rot)}
            x={GX + p.x}
            y={GY + p.y}
            marked={marked && marked.has(p.piece)}
          />
        )
      })}
    </>
  )
}

/** Solo la valigia, per il risultato e il confronto. */
export function SuitcaseView({
  data,
  placements,
  marked,
  label,
}: {
  data: SuitcaseData
  placements: Placement[]
  marked?: Set<number>
  label: string
}) {
  return (
    <svg viewBox="0.3 0 6.4 5.95" className={styles.board} role="img" aria-label={label}>
      <SuitcaseBody>
        <Placed data={data} placements={placements} marked={marked} />
      </SuitcaseBody>
    </svg>
  )
}
