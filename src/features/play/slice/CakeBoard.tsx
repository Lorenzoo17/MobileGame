import { useRef, useState, type PointerEvent } from 'react'
import { CAKE_RADIUS, CENTER, clip, outlineOf, pieceOf, SQUARE_HALF, type Cake, type Cut, type Point } from '../../../../shared/slice.ts'
import { play } from '../../../audio/engine.ts'
import styles from './CakeBoard.module.css'

const INK = '#1d1445'
/** Quanto vicino a una maniglia bisogna toccare per prenderla, in unità del tavolo. */
const GRAB = 10

/** Un taglio da mostrare, con il colore di chi l'ha fatto. */
export type CutLine = { id: string; cut: Cut; color: string }

type Props = {
  cake: Cake
  /** Il taglio in corso: si disegna trascinando e si corregge con le maniglie. */
  editing?: { cut: Cut | null; onChange: (cut: Cut) => void }
  /** Tagli da guardare soltanto (nel confronto). */
  lines?: CutLine[]
  /** Dopo la conferma: la fetta dell'invitato in risalto, con le percentuali. */
  reveal?: Cut
  label: string
  className?: string
}

const pathOf = (polygon: Point[]) => (polygon.length < 3 ? '' : `M${polygon.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join('L')}Z`)

/** La retta del taglio, allungata fino ai bordi del tavolo. */
function across({ a, b }: Cut): [Point, Point] | null {
  const dx = b.x - a.x
  const dy = b.y - a.y
  let low = -Infinity
  let high = Infinity
  for (const [d, start, min, max] of [
    [dx, a.x, -2, 102],
    [dy, a.y, -2, 102],
  ] as const) {
    if (Math.abs(d) < 1e-9) {
      if (start < min || start > max) return null
      continue
    }
    const t1 = (min - start) / d
    const t2 = (max - start) / d
    low = Math.max(low, Math.min(t1, t2))
    high = Math.min(high, Math.max(t1, t2))
  }
  if (!(low < high) || !Number.isFinite(low)) return null
  return [
    { x: a.x + low * dx, y: a.y + low * dy },
    { x: a.x + high * dx, y: a.y + high * dy },
  ]
}

function centroid(polygon: Point[]): Point & { area: number } {
  let area = 0
  let x = 0
  let y = 0
  polygon.forEach((p, i) => {
    const q = polygon[(i + 1) % polygon.length]!
    const f = p.x * q.y - q.x * p.y
    area += f
    x += (p.x + q.x) * f
    y += (p.y + q.y) * f
  })
  return area === 0 ? { x: CENTER.x, y: CENTER.y, area: 0 } : { x: x / (3 * area), y: y / (3 * area), area: Math.abs(area / 2) }
}

/** Il centro di una fetta, buco escluso: lì va l'etichetta con la percentuale. */
function middleOf(outer: Point[], hole: Point[] | null): Point {
  const o = centroid(outer)
  if (!hole || hole.length < 3) return o
  const h = centroid(hole)
  const rest = o.area - h.area
  return rest <= 0
    ? o
    : {
        x: (o.x * o.area - h.x * h.area) / rest,
        y: (o.y * o.area - h.y * h.area) / rest,
      }
}

const at = (radius: number, degrees: number, from: Point = CENTER): Point => ({
  x: from.x + radius * Math.cos((degrees * Math.PI) / 180),
  y: from.y + radius * Math.sin((degrees * Math.PI) / 180),
})

function Strawberry({ x, y }: Point) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0,-3.2 C3,-3.2 3.6,0.4 0,3.6 C-3.6,0.4 -3,-3.2 0,-3.2Z" fill="#e5484d" />
      <path d="M-2,-3.2 L0,-1.6 L2,-3.2 L0,-4.4Z" fill="#1f7a5c" />
    </g>
  )
}

const Star = ({ x, y, r }: Point & { r: number }) => (
  <polygon
    fill="#ffd43b"
    stroke="#e0a800"
    strokeWidth={0.6}
    points={Array.from({ length: 10 }, (_, i) => {
      const p = at(i % 2 ? r * 0.45 : r, -90 + i * 36, { x, y })
      return `${p.x.toFixed(2)},${p.y.toFixed(2)}`
    }).join(' ')}
  />
)

/** Il dolce disegnato dall'alto: sagome nette, poche decorazioni che non aiutano a misurare. */
function Dessert({ cake }: { cake: Cake }) {
  if (cake.kind === 'torta') {
    return (
      <g>
        <circle cx={50} cy={50} r={CAKE_RADIUS + 1.5} fill="#f2bd6d" />
        <circle cx={50} cy={50} r={CAKE_RADIUS - 3} fill="#ffb3d4" />
        {Array.from({ length: 14 }, (_, i) => {
          const p = at(CAKE_RADIUS - 7.5, i * (360 / 14))
          return <circle key={i} cx={p.x} cy={p.y} r={2.2} fill="#fff6fa" />
        })}
        {[30, 110, 190, 260, 330].map((d) => (
          <Strawberry key={d} {...at(19, d)} />
        ))}
        <Star x={50} y={50} r={6} />
      </g>
    )
  }
  if (cake.kind === 'crostata') {
    const h = SQUARE_HALF
    const strips = [-18, -6, 6, 18]
    return (
      <g transform={`rotate(${cake.angle} 50 50)`}>
        <rect x={50 - h - 1.5} y={50 - h - 1.5} width={2 * h + 3} height={2 * h + 3} rx={4} fill="#eea94f" />
        <rect x={50 - h + 4} y={50 - h + 4} width={2 * h - 8} height={2 * h - 8} rx={2} fill="#ff7a6b" />
        {strips.map((s) => (
          <g key={s} fill="#f6c67a">
            <rect x={50 + s - 2} y={50 - h + 4} width={4} height={2 * h - 8} />
            <rect x={50 - h + 4} y={50 + s - 2} width={2 * h - 8} height={4} />
          </g>
        ))}
      </g>
    )
  }
  const { hole } = cake
  const ring = (outer: number, inner: number) =>
    `M${50 + outer},50 a${outer},${outer} 0 1,0 ${-2 * outer},0 a${outer},${outer} 0 1,0 ${2 * outer},0Z ` +
    `M${hole.x + inner},${hole.y} a${inner},${inner} 0 1,0 ${-2 * inner},0 a${inner},${inner} 0 1,0 ${2 * inner},0Z`
  const sprinkles = Array.from({ length: 22 }, (_, i) => ({
    ...at(30 - (i % 3) * 3, i * (360 / 22) + (i % 2) * 7),
    turn: i * 47,
  })).filter((p) => Math.hypot(p.x - hole.x, p.y - hole.y) > hole.r + 4)
  const colors = ['#ffd43b', '#4be0b0', '#74ccff', '#ffffff', '#c6ee52']
  return (
    <g>
      <path d={ring(CAKE_RADIUS + 1.5, hole.r - 1.5)} fill="#e9a54e" fillRule="evenodd" />
      <path d={ring(CAKE_RADIUS - 3, hole.r + 2.5)} fill="#a76bdb" fillRule="evenodd" />
      {sprinkles.map((p, i) => (
        <rect
          key={i}
          x={p.x - 1.6}
          y={p.y - 0.5}
          width={3.2}
          height={1}
          rx={0.5}
          fill={colors[i % colors.length]}
          transform={`rotate(${p.turn} ${p.x} ${p.y})`}
        />
      ))}
    </g>
  )
}

/** La fetta dell'invitato resta com'è e il resto del dolce si schiarisce: si vede con qualsiasi glassa. */
function Reveal({ cake, cut }: { cake: Cake; cut: Cut }) {
  const { outer, hole } = outlineOf(cake)
  const mine = pieceOf(cake, cut)
  const pieces = [false, true].map((right) => {
    const o = clip(outer, cut, right)
    const h = hole ? clip(hole, cut, right) : null
    return {
      right,
      d: `${pathOf(o)} ${h ? pathOf(h) : ''}`,
      middle: middleOf(o, h),
    }
  })
  return (
    <g>
      {pieces.map(({ right, d, middle }) => {
        const isMine = right === mine.right
        const share = isMine ? mine.share : 100 - mine.share
        const text = `${Math.round(share)}%`
        return (
          <g key={String(right)}>
            <path
              d={d}
              fill={isMine ? 'none' : '#fff'}
              fillOpacity={0.6}
              fillRule="evenodd"
              stroke={isMine ? INK : 'none'}
              strokeWidth={1}
              strokeLinejoin="round"
            />
            <g transform={`translate(${middle.x} ${middle.y})`}>
              <g className={styles.pop}>
                <rect x={-9} y={-4.6} width={18} height={9.2} rx={4.6} fill={isMine ? INK : '#fff'} />
                <text textAnchor="middle" dominantBaseline="central" className={styles.percent} fill={isMine ? '#fff' : INK}>
                  {text}
                </text>
              </g>
            </g>
          </g>
        )
      })}
    </g>
  )
}

/** Il tavolo con un dolce: si taglia con il dito, si guardano i tagli degli altri. */
export function CakeBoard({ cake, editing, lines = [], reveal, label, className }: Props) {
  const ref = useRef<SVGSVGElement>(null)
  const [dragging, setDragging] = useState<'a' | 'b' | null>(null)
  const cut = editing?.cut ?? null

  const toBoard = (event: PointerEvent): Point => {
    const matrix = ref.current?.getScreenCTM()?.inverse()
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix)
    const keep = (n: number) => Math.min(150, Math.max(-50, Math.round(n * 100) / 100))
    return { x: keep(p.x), y: keep(p.y) }
  }

  const down = (event: PointerEvent<SVGSVGElement>) => {
    if (!editing) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const p = toBoard(event)
    const near = (q: Point) => Math.hypot(q.x - p.x, q.y - p.y) < GRAB
    if (cut && near(cut.a)) setDragging('a')
    else if (cut && near(cut.b)) setDragging('b')
    else {
      setDragging('b')
      editing.onChange({ a: p, b: p })
    }
  }
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (!editing || !dragging || !cut) return
    editing.onChange({ ...cut, [dragging]: toBoard(event) })
  }
  const up = () => {
    if (dragging) play('slice.cut')
    setDragging(null)
  }

  const shown: CutLine[] = [...lines, ...(cut ? [{ id: 'mio', cut, color: INK }] : [])]

  return (
    <svg
      ref={ref}
      viewBox="-4 -4 108 108"
      className={`${styles.board} ${editing ? styles.editing : ''} ${className ?? ''}`}
      role="img"
      aria-label={label}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <circle cx={50} cy={51.5} r={48} fill="#cfdcd8" />
      <circle cx={50} cy={50} r={48} fill="#fff" />
      <Dessert cake={cake} />
      {reveal && <Reveal cake={cake} cut={reveal} />}
      {shown.map(({ id, cut: line, color }) => {
        const ends = across(line)
        if (!ends) return null
        const [p, q] = ends
        return (
          <g key={id}>
            {color !== INK && <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={INK} strokeWidth={2.6} strokeLinecap="round" />}
            <line
              x1={p.x}
              y1={p.y}
              x2={q.x}
              y2={q.y}
              stroke={color}
              strokeWidth={color === INK ? 1.4 : 1.6}
              strokeDasharray={color === INK ? '3.2 2.2' : undefined}
              strokeLinecap="round"
            />
          </g>
        )
      })}
      {editing &&
        cut &&
        !reveal &&
        [cut.a, cut.b].map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y})`}>
            <circle r={GRAB} fill="transparent" />
            <circle r={3.6} fill="#fff" stroke="#0a7570" strokeWidth={1.4} />
            <circle r={1.6} fill="#0a7570" />
          </g>
        ))}
    </svg>
  )
}
