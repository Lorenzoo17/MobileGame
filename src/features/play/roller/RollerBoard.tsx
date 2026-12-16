import type { ReactNode, Ref } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { allCells, cellKey, isCell, type Board, type Block, type Dir } from '../../../../shared/roller.ts'
import { faceOf } from '../../../components/Avatar.tsx'
import css from './RollerBoard.module.css'

/*
 * La pedana vista in isometria. Le caselle sono rombi con un po' di spessore; il blocco è una scatola
 * con otto spigoli veri, così quando rotola gira davvero sullo spigolo e si vede da che parte cade.
 */

export type Vec3 = [x: number, y: number, z: number]

const HW = 10
const HH = 5
const ZH = 11
const SLAB = 0.35
const GAP = 0.05
const INK = '#1d1445'
/** Da dove guarda chi gioca: serve a capire quali facce del blocco si vedono. */
const VIEW: Vec3 = [1, 1, (2 * HH) / ZH]
/** La luce viene da dietro a sinistra, un po' dall'alto. */
const LIGHT: Vec3 = [-0.35, -0.55, 0.76]

export const project = ([x, y, z]: Vec3): [number, number] => [(x - y) * HW, (x + y) * HH - z * ZH]
const pts = (ps: Vec3[]) => ps.map((p) => project(p).join(',')).join(' ')
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]]
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
const unit = (a: Vec3): Vec3 => {
  const n = Math.hypot(...a) || 1
  return [a[0] / n, a[1] / n, a[2] / n]
}

/** Gli spigoli del blocco: il numero i vale bx + 2·by + 4·bz, come in una scatola 1 × 1 × 2 in piedi. */
export const standing = (x: number, y: number): Vec3[] =>
  Array.from({ length: 8 }, (_, i) => [x + (i & 1), y + ((i >> 1) & 1), 2 * ((i >> 2) & 1)] as Vec3)

/** Le facce: le prime due sono le punte quadrate, dove sta la faccia dell'avatar. */
const FACES = [
  [0, 1, 3, 2],
  [4, 5, 7, 6],
  [0, 2, 6, 4],
  [1, 3, 7, 5],
  [0, 1, 5, 4],
  [2, 3, 7, 6],
]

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

function BlockShape({ verts, drop = 0, color, shape }: DrawnBlock) {
  const down = verts.map(([x, y, z]) => [x, y, z - 3 * drop * drop] as Vec3)
  const center = down.reduce<Vec3>((c, v) => [c[0] + v[0] / 8, c[1] + v[1] / 8, c[2] + v[2] / 8], [0, 0, 0])
  return (
    <g opacity={1 - drop} className={css.block}>
      {FACES.map((face, i) => {
        const p = face.map((n) => down[n]!)
        let normal = unit(cross(sub(p[1]!, p[0]!), sub(p[3]!, p[0]!)))
        const mid = p.reduce<Vec3>((c, v) => [c[0] + v[0] / 4, c[1] + v[1] / 4, c[2] + v[2] / 4], [0, 0, 0])
        if (dot(normal, sub(mid, center)) < 0) normal = [-normal[0], -normal[1], -normal[2]]
        if (dot(normal, VIEW) <= 0.001) return null
        const shade = Math.max(0, 0.8 - dot(normal, LIGHT)) * 0.2
        return (
          <g key={i}>
            <polygon points={pts(p)} fill={color} stroke={INK} strokeWidth={0.7} strokeLinejoin="round" />
            <polygon points={pts(p)} fill={INK} fillOpacity={shade} />
            {i < 2 && shape && <Face corners={p} shape={shape} />}
          </g>
        )
      })}
    </g>
  )
}

/**
 * La faccia dell'avatar stampata sulla punta che si vede: il quadrato 100 × 100 del disegno
 * va sulla faccia del blocco, con il "su" verso lo spigolo più in alto sullo schermo.
 */
function Face({ corners, shape }: { corners: Vec3[]; shape: AvatarShape }) {
  const s = corners.map(project)
  const edges = [
    [s[1]![0] - s[0]![0], s[1]![1] - s[0]![1]],
    [s[3]![0] - s[0]![0], s[3]![1] - s[0]![1]],
  ]
  // Il lato che scende di più sullo schermo fa da "giù"; l'altro, verso destra, da "destra".
  const downIndex = Math.abs(edges[0]![1]) > Math.abs(edges[1]![1]) ? 0 : 1
  let v = edges[downIndex]!
  let u = edges[1 - downIndex]!
  let origin = s[0]!
  if (v[1] < 0) {
    origin = [origin[0] + v[0], origin[1] + v[1]]
    v = [-v[0], -v[1]]
  }
  if (u[0] < 0) {
    origin = [origin[0] + u[0], origin[1] + u[1]]
    u = [-u[0], -u[1]]
  }
  const k = 0.01
  return (
    <g transform={`matrix(${u[0] * k} ${u[1] * k} ${v[0] * k} ${v[1] * k} ${origin[0]} ${origin[1]})`} className={css.face}>
      {faceOf(shape)}
    </g>
  )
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
          </g>
        )
      })}
      {block && !block.behind && blockShape}
      {children}
    </svg>
  )
}
