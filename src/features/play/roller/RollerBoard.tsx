import type { ReactNode, Ref } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { allCells, cellKey, isCell, type Board, type Block, type Dir } from '../../../../shared/roller.ts'
import { INK, pts, project, Solid, type Vec3 } from '../iso/Solid.tsx'
import css from './RollerBoard.module.css'

/*
 * La pedana vista in isometria. Le caselle sono rombi con un po' di spessore; il blocco è una scatola
 * con otto spigoli veri, così quando rotola gira davvero sullo spigolo e si vede da che parte cade.
 */

const SLAB = 0.35
const GAP = 0.05

/** Gli spigoli del blocco: il numero i vale bx + 2·by + 4·bz, come in una scatola 1 × 1 × 2 in piedi. */
export const standing = (x: number, y: number): Vec3[] =>
  Array.from({ length: 8 }, (_, i) => [x + (i & 1), y + ((i >> 1) & 1), 2 * ((i >> 2) & 1)] as Vec3)

/** Il blocco girato di un angolo (0–1 = 0°–90°) sullo spigolo verso la direzione della mossa. */
export function rolled(verts: Vec3[], dir: Dir, amount: number): Vec3[] {
  const xs = verts.map((v) => v[0])
  const ys = verts.map((v) => v[1])
  const angle = (amount * Math.PI) / 2
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const alongX = dir === 'E' || dir === 'W'
  const forward = dir === 'E' || dir === 'S'
  const pivot = alongX ? (forward ? Math.max(...xs) : Math.min(...xs)) : forward ? Math.max(...ys) : Math.min(...ys)
  const s = forward ? sin : -sin
  return verts.map(([x, y, z]) => {
    const d = (alongX ? x : y) - pivot
    const along = pivot + d * cos + z * s
    const up = -d * s + z * cos
    return alongX ? [along, y, up] : [x, along, up]
  })
}

/** Finito il giro, gli spigoli tornano su numeri interi: niente errori che si accumulano. */
export const settle = (verts: Vec3[]): Vec3[] => verts.map((v) => v.map((n) => Math.round(n)) as Vec3)

/** La scatola che corrisponde a una posizione del blocco, per i disegni fermi. */
export function blockVerts(block: Block): Vec3[] {
  const base = standing(block.x, block.y)
  if (block.lie === 'up') return base
  // Disteso: è il blocco in piedi due caselle più in là, rotolato indietro di un quarto.
  return block.lie === 'x' ? settle(rolled(standing(block.x + 2, block.y), 'W', 1)) : settle(rolled(standing(block.x, block.y + 2), 'N', 1))
}

export type DrawnBlock = {
  verts: Vec3[]
  /** Quanto è già sceso nel vuoto, da 0 a 1. */
  drop?: number
  /** Cade dietro alla pedana: va disegnato prima delle caselle. */
  behind?: boolean
  color: string
  shape?: AvatarShape
}

/** Il blocco; la faccia dell'avatar sta sulle punte quadrate (sotto e sopra, quando è in piedi). */
function BlockShape({ verts, drop = 0, color, shape }: DrawnBlock) {
  const down = verts.map(([x, y, z]) => [x, y, z - 3 * drop * drop] as Vec3)
  return <Solid verts={down} color={color} opacity={1 - drop} shape={shape} faces={[0, 1]} />
}

/** Il riquadro che contiene la pedana, con il posto per il blocco in piedi. */
export function boardBox(board: Board, pad = 6) {
  const corners = allCells(board).flatMap(([x, y]) => [
    project([x, y, 2.2]),
    project([x + 1, y + 1, -SLAB]),
    project([x, y + 1, 0]),
    project([x + 1, y, 0]),
  ])
  const xs = corners.map((c) => c[0])
  const ys = corners.map((c) => c[1])
  const [x0, y0] = [Math.min(...xs) - pad, Math.min(...ys) - pad]
  return `${x0} ${y0} ${Math.max(...xs) + pad - x0} ${Math.max(...ys) + pad - y0}`
}

type Props = {
  board: Board
  colored: Set<string>
  /** Il colore con cui si dipinge. */
  paint: string
  block?: DrawnBlock
  label: string
  viewBox?: string
  svgRef?: Ref<SVGSVGElement>
  /** Le caselle appena colorate fanno un piccolo salto. */
  fresh?: Set<string>
  /** Quello che sta sul pavimento, sotto il blocco: le frecce delle mosse possibili. */
  children?: ReactNode
}

export function RollerBoard({ board, colored, paint, block, label, viewBox, svgRef, fresh, children }: Props) {
  const cells = allCells(board).sort((a, b) => a[0] + a[1] - (b[0] + b[1]))
  const blockShape = block && <BlockShape {...block} />
  return (
    <svg ref={svgRef} viewBox={viewBox ?? boardBox(board)} className={css.svg} role="img" aria-label={label}>
      {block?.behind && blockShape}
      {cells.map(([x, y]) => {
        const done = colored.has(cellKey(x, y))
        // Le caselle colorate sono un po' più chiare del blocco, così lui si stacca sempre.
        const top = done ? `color-mix(in oklab, ${paint}, #fff 35%)` : '#fbf1dc'
        const side = done ? paint : '#d8bf94'
        const [a, b] = [x + GAP, x + 1 - GAP]
        const [c, d] = [y + GAP, y + 1 - GAP]
        return (
          <g key={`${x},${y}`} className={fresh?.has(cellKey(x, y)) ? css.fresh : undefined}>
            {!isCell(board, x + 1, y) && (
              <polygon
                points={pts([
                  [b, c, 0],
                  [b, d, 0],
                  [b, d, -SLAB],
                  [b, c, -SLAB],
                ])}
                fill={side}
                stroke={INK}
                strokeWidth={0.5}
                strokeLinejoin="round"
              />
            )}
            {!isCell(board, x, y + 1) && (
              <polygon
                points={pts([
                  [a, d, 0],
                  [b, d, 0],
                  [b, d, -SLAB],
                  [a, d, -SLAB],
                ])}
                fill={side}
                fillOpacity={0.85}
                stroke={INK}
                strokeWidth={0.5}
                strokeLinejoin="round"
              />
            )}
            <polygon
              points={pts([
                [a, c, 0],
                [b, c, 0],
                [b, d, 0],
                [a, d, 0],
              ])}
              fill={top}
              stroke={INK}
              strokeWidth={0.5}
              strokeLinejoin="round"
            />
            {/* La cornice chiara dentro alla casella. */}
            <polygon
              points={pts([
                [a + 0.12, c + 0.12, 0],
                [b - 0.12, c + 0.12, 0],
                [b - 0.12, d - 0.12, 0],
                [a + 0.12, d - 0.12, 0],
              ])}
              fill="#fff"
              fillOpacity={done ? 0.18 : 0.45}
              stroke={done ? '#fff' : '#e6cf9f'}
              strokeWidth={0.35}
              strokeLinejoin="round"
            />
          </g>
        )
      })}
      {children}
      {block && !block.behind && blockShape}
    </svg>
  )
}
