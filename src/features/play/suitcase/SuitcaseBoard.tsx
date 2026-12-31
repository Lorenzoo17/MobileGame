import type { ReactNode } from 'react'
import { cellsOf, rotated, type Box, type Cell, type Placement } from '../../../../shared/suitcase.ts'
import styles from './SuitcaseBoard.module.css'

/** La griglia della valigia, in caselle: tutto il disegno è misurato in caselle. */
export const GX = 1
export const GY = 1.1
export const COLORS = ['#ff8270', '#74ccff', '#ffd43b', '#7bd389', '#c792ea', '#ffa94d']
const SHADES = ['#c9584a', '#3f8fc4', '#c99a10', '#4fa55a', '#9161bd', '#d9772a']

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
  className?: string
}

/** Un pezzo a blocchetti: ogni casella ha lo spessore sotto, e il valore scritto in mezzo. */
export function PieceShape({ cells, index, value, x, y, scale = 1, ghost = false, marked, className }: PieceProps) {
  const [lx, ly] = labelCell(cells)
  const s = scale
  const look = ghost ? styles.ghost : marked === false ? styles.same : ''
  return (
    <g className={`${look} ${className ?? ''}`} data-piece={index}>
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

/** L'ombra di un pezzo sul vassoio: il suo posto, anche quando il pezzo non c'è. */
export function PieceShadow({ cells, x, y, scale }: { cells: Cell[]; x: number; y: number; scale: number }) {
  return (
    <g className={styles.shadow}>
      {cells.map(([cx, cy]) => (
        <rect
          key={`${cx}-${cy}`}
          x={x + cx * scale + 0.04 * scale}
          y={y + cy * scale + 0.06 * scale}
          width={0.92 * scale}
          height={0.92 * scale}
          rx={0.16 * scale}
        />
      ))}
    </g>
  )
}

/** La valigia aperta vista dall'alto, con lo spessore davanti e il manico. lid: chiusa; shut: si vede chiusa e poi si riapre. */
export function SuitcaseBody({
  cols,
  rows,
  children,
  lid = false,
  shut = false,
}: {
  cols: number
  rows: number
  children?: ReactNode
  lid?: boolean
  shut?: boolean
}) {
  return (
    <g>
      <rect x={GX + cols / 2 - 0.9} y={GY - 0.85} width={1.8} height={0.6} rx={0.3} className={styles.handleEdge} />
      <rect x={GX + cols / 2 - 0.9} y={GY - 0.85} width={1.8} height={0.6} rx={0.3} className={styles.handle} />
      {[-0.9, 0.9].map((side) => (
        <rect key={side} x={GX + cols / 2 + side - 0.17} y={GY - 0.52} width={0.34} height={0.24} rx={0.06} className={styles.brass} />
      ))}
      <rect x={GX - 0.45} y={GY - 0.35} width={cols + 0.9} height={rows + 0.9} rx={0.35} className={styles.side} />
      <rect x={GX - 0.45} y={GY - 0.35} width={cols + 0.9} height={rows + 0.62} rx={0.35} className={styles.case} />
      {/* Gli angoli e le chiusure d'ottone, la cucitura e la luce sul bordo. */}
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={i % 2 ? GX + cols - 0.02 : GX - 0.45}
          y={i > 1 ? GY + rows - 0.2 : GY - 0.35}
          width={0.47}
          height={0.47}
          rx={0.2}
          className={styles.brass}
        />
      ))}
      <rect x={GX - 0.25} y={GY - 0.21} width={cols + 0.5} height={rows + 0.4} rx={0.2} className={styles.stitch} />
      {[0.25, 0.75].map((at) => (
        <g key={at}>
          <rect x={GX + cols * at - 0.27} y={GY + rows + 0.1} width={0.54} height={0.34} rx={0.08} className={styles.brass} />
          <circle cx={GX + cols * at} cy={GY + rows + 0.27} r={0.06} className={styles.hole} />
        </g>
      ))}
      <rect x={GX - 0.08} y={GY - 0.08} width={cols + 0.16} height={rows + 0.16} rx={0.15} className={styles.lining} />
      {Array.from({ length: (cols - 1) * (rows - 1) }, (_, i) => (
        <circle key={`b${i}`} cx={GX + (i % (cols - 1)) + 1} cy={GY + Math.floor(i / (cols - 1)) + 1} r={0.07} className={styles.button} />
      ))}
      {Array.from({ length: cols * rows }, (_, i) => (
        <rect
          key={i}
          x={GX + (i % cols) + 0.06}
          y={GY + Math.floor(i / cols) + 0.06}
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
        width={cols + 0.9}
        height={rows + 0.62}
        rx={0.35}
        className={`${styles.lid} ${lid ? styles.lidClosed : ''} ${shut ? styles.lidReveal : ''}`}
      />
    </g>
  )
}

/** I pezzi messi nella valigia. */
export function Placed({ box, placements, marked }: { box: Box; placements: Placement[]; marked?: Set<number> }) {
  return (
    <>
      {placements.map((p) => {
        const cells = cellsOf(box, p)
        if (!cells) return null
        return (
          <PieceShape
            key={p.piece}
            index={p.piece}
            value={box.pieces[p.piece]!.value}
            cells={rotated(box.pieces[p.piece]!.cells, p.rot)}
            x={GX + p.x}
            y={GY + p.y}
            marked={marked && marked.has(p.piece)}
          />
        )
      })}
    </>
  )
}

/** Solo la valigia, per il risultato e il confronto. shut: appena chiusa, si riapre per far vedere cosa c'è. */
export function SuitcaseView({
  box,
  placements,
  marked,
  label,
  shut = false,
}: {
  box: Box
  placements: Placement[]
  marked?: Set<number>
  label: string
  shut?: boolean
}) {
  return (
    <svg viewBox={`${GX - 0.7} 0 ${box.cols + 1.4} ${box.rows + 1.95}`} className={styles.board} role="img" aria-label={label}>
      <SuitcaseBody cols={box.cols} rows={box.rows} shut={shut}>
        <Placed box={box} placements={placements} marked={marked} />
      </SuitcaseBody>
    </svg>
  )
}
