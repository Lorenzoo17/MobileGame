import { memo, useId, type ReactNode } from 'react'
import {
  BAR_RADIUS,
  FOUL,
  HALF,
  LAUNCH,
  LENGTH,
  POST_RADIUS,
  RADIUS,
  type MarbleData,
  type Obstacle,
  type Point,
} from '../../../../shared/marbles.ts'
import { INK, type Vec3 } from '../iso/Solid.tsx'
import css from './Track.module.css'

/*
 * La pista vista dall'alto e da dietro il punto di lancio, con una prospettiva vera ma leggera:
 * il fondo è un po' più piccolo del davanti. Il prato e la fiera intorno li mette NightFair.
 * Prima il basamento e il piano di legno, poi il bersaglio dipinto, le sponde, e infine ostacoli e biglie
 * dai più lontani ai più vicini.
 */

const CAMERA: Vec3 = [0, -6.5, 25]
const LOOK: Vec3 = [0, 8, 0]
const [, FY, FZ] = (() => {
  const d: Vec3 = [LOOK[0] - CAMERA[0], LOOK[1] - CAMERA[1], LOOK[2] - CAMERA[2]]
  const n = Math.sqrt(d[1] * d[1] + d[2] * d[2])
  return [0, d[1] / n, d[2] / n]
})()
/** Verso l'alto dello schermo: perpendicolare allo sguardo. */
const [UY, UZ] = [-FZ, FY]
const FOCAL = 10 * Math.sqrt((LOOK[1] - CAMERA[1]) ** 2 + (LOOK[2] - CAMERA[2]) ** 2)

const depthOf = (y: number, z = 0) => (y - CAMERA[1]) * FY + (z - CAMERA[2]) * FZ
export function project([x, y, z]: Vec3): [number, number] {
  const depth = depthOf(y, z)
  const up = (y - CAMERA[1]) * UY + (z - CAMERA[2]) * UZ
  return [(FOCAL * (x - CAMERA[0])) / depth, (-FOCAL * up) / depth]
}
const f1 = (n: number) => n.toFixed(2)
const poly = (ps: Vec3[]) => ps.map((p) => project(p).map(f1).join(',')).join(' ')
const flat = (ps: Point[], z = 0) => poly(ps.map(([x, y]) => [x, y, z]))
const circle = ([cx, cy]: Point, r: number, n = 48): Point[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]
  })

/**
 * Dalla spinta sullo schermo alla direzione sulla pista: quella che, disegnata, va dove punta il dito.
 * dx, dy in qualunque unità dello schermo (contano solo le proporzioni); torna una direzione lunga 1.
 */
export function aimFromScreen(dx: number, dy: number): Point {
  const e = 0.01
  const [x0, y0] = project([LAUNCH[0], LAUNCH[1], 0])
  const [ax, ay] = project([LAUNCH[0] + e, LAUNCH[1], 0])
  const [bx, by] = project([LAUNCH[0], LAUNCH[1] + e, 0])
  // Le colonne: quanto si sposta il punto sullo schermo andando un poco avanti in x e in y.
  const [j11, j21, j12, j22] = [(ax - x0) / e, (ay - y0) / e, (bx - x0) / e, (by - y0) / e]
  const det = j11 * j22 - j12 * j21
  const wx = (j22 * dx - j12 * dy) / det
  const wy = (-j21 * dx + j11 * dy) / det
  const n = Math.sqrt(wx * wx + wy * wy) || 1
  return [wx / n, wy / n]
}

// ---------------------------------------------------------------- I pezzi solidi

/**
 * Un pezzo dritto: la base (in senso antiorario, vista dall'alto) alzata da z0 a z1.
 * Si vedono i fianchi rivolti verso chi guarda e il sopra. round: è un cilindro, i fianchi senza righe fra loro.
 */
function Prism({
  base,
  z0,
  z1,
  color,
  top = color,
  round = false,
}: {
  base: Point[]
  z0: number
  z1: number
  color: string
  top?: string
  round?: boolean
}) {
  const n = base.length
  const seen = base.map((p, i) => {
    const q = base[(i + 1) % n]!
    const [nx, ny] = [q[1] - p[1], -(q[0] - p[0])]
    const [mx, my] = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]
    return nx * (CAMERA[0] - mx) + ny * (CAMERA[1] - my) > 0
  })
  const side = (i: number) => {
    const p = base[i]!
    const q = base[(i + 1) % n]!
    return poly([
      [p[0], p[1], z0],
      [q[0], q[1], z0],
      [q[0], q[1], z1],
      [p[0], p[1], z1],
    ])
  }
  // Dove un fianco visto confina con uno nascosto: lì va la riga del contorno, nei cilindri.
  const edges = round ? base.flatMap((p, i) => (seen[i] !== seen[(i - 1 + n) % n] ? [p] : [])) : []
  return (
    <g>
      {round && <polygon points={flat(base, z0)} fill={color} className={css.ink} />}
      {base.map((_, i) =>
        seen[i] ? (
          <g key={i}>
            <polygon points={side(i)} fill={color} className={round ? css.smooth : css.ink} stroke={round ? color : undefined} />
            {!round && <polygon points={side(i)} className={css.shade} />}
          </g>
        ) : null,
      )}
      {edges.map(([x, y], i) => {
        const [ax, ay] = project([x, y, z0])
        const [bx, by] = project([x, y, z1])
        return <line key={i} x1={f1(ax)} y1={f1(ay)} x2={f1(bx)} y2={f1(by)} className={css.ink} />
      })}
      <polygon points={flat(base, z1)} fill={top} className={css.ink} />
    </g>
  )
}

const rect = (x0: number, y0: number, x1: number, y1: number): Point[] => [
  [x0, y0],
  [x1, y0],
  [x1, y1],
  [x0, y1],
]

const RAIL = 0.38
const RAIL_HIGH = 0.45
const FRONT = -0.3

/** L'ombra di un pezzo sul legno: la sua base, spostata un po'. */
const Shadow = ({ base }: { base: Point[] }) => (
  <polygon points={flat(base.map(([x, y]) => [x + 0.13, y - 0.1]))} fill={INK} opacity="0.2" />
)
const barOf = (a: Point, b: Point): Point[] => {
  const [[ax, ay], [bx, by]] = [a, b]
  const len = Math.sqrt((bx - ax) ** 2 + (by - ay) ** 2) || 1
  const [nx, ny] = [(-(by - ay) / len) * BAR_RADIUS, ((bx - ax) / len) * BAR_RADIUS]
  return [
    [ax - nx, ay - ny],
    [bx - nx, by - ny],
    [bx + nx, by + ny],
    [ax + nx, ay + ny],
  ]
}
/** Un segno piatto sopra al legno: una linea fra due punti, a una certa altezza. */
const Mark = ({ from, to, z = 0, className }: { from: Point; to: Point; z?: number; className?: string }) => {
  const [x1, y1] = project([...from, z])
  const [x2, y2] = project([...to, z])
  return <line x1={f1(x1)} y1={f1(y1)} x2={f1(x2)} y2={f1(y2)} className={className} />
}

const ObstacleArt = memo(function ObstacleArt({ o }: { o: Obstacle }) {
  if (o.kind === 'paletto') {
    const base = circle(o.at, POST_RADIUS, 20)
    return (
      <g>
        <Shadow base={base} />
        <Prism base={base} z0={0} z1={0.26} color="#3d8bff" round />
        <Prism base={base} z0={0.26} z1={0.42} color="#fff7e6" round />
        <Prism base={base} z0={0.42} z1={0.68} color="#74ccff" top="#fbf1dc" round />
        <polygon points={flat(circle(o.at, POST_RADIUS * 0.58, 16), 0.68)} fill="#e5484d" className={css.ink} />
        <polygon points={flat(circle([o.at[0] - 0.07, o.at[1] + 0.07], POST_RADIUS * 0.18, 10), 0.68)} fill="#ffffff" opacity="0.8" />
      </g>
    )
  }
  const base = barOf(o.a, o.b)
  const along = (t: number): Point => [o.a[0] + (o.b[0] - o.a[0]) * t, o.a[1] + (o.b[1] - o.a[1]) * t]
  const [ux, uy] = [base[3]![0] - base[0]![0], base[3]![1] - base[0]![1]]
  // Le strisce bianche e rosse, come le sbarre della fiera.
  const stripe = (t: number): Point[] => {
    const [p, q] = [along(t), along(t + 0.12)]
    return [
      [p[0] - ux / 2, p[1] - uy / 2],
      [q[0] - ux / 2, q[1] - uy / 2],
      [q[0] + ux / 2, q[1] + uy / 2],
      [p[0] + ux / 2, p[1] + uy / 2],
    ]
  }
  return (
    <g>
      <Shadow base={base} />
      <Prism base={base} z0={0} z1={0.42} color="#e0a02a" top="#ffd43b" />
      {[0.12, 0.44, 0.76].map((t) => (
        <polygon key={t} points={flat(stripe(t), 0.42)} fill="#e5484d" />
      ))}
      <polygon points={flat(base, 0.42)} fill="none" className={css.ink} />
    </g>
  )
})
const obstacleY = (o: Obstacle) => (o.kind === 'paletto' ? o.at[1] : Math.max(o.a[1], o.b[1]))

// ---------------------------------------------------------------- Le biglie

export type DrawnMarble = { x: number; y: number; color: string; key: string | number }

function MarbleArt({ m, shine }: { m: DrawnMarble; shine: string }) {
  const [cx, cy] = project([m.x, m.y, RADIUS])
  const r = (FOCAL * RADIUS) / depthOf(m.y, RADIUS)
  const [sx, sy] = project([m.x + 0.06, m.y + 0.04, 0])
  return (
    <g>
      <ellipse cx={f1(sx)} cy={f1(sy)} rx={f1(r * 1.02)} ry={f1(r * 0.62)} fill={INK} opacity="0.28" />
      <circle cx={f1(cx)} cy={f1(cy)} r={f1(r)} fill={m.color} className={css.ink} />
      <path
        d={`M${f1(cx - r * 0.62)} ${f1(cy + r * 0.25)}q${f1(r * 0.5)} ${f1(-r * 0.75)} ${f1(r * 1.2)} ${f1(-r * 0.1)}`}
        className={css.swirl}
        strokeWidth={f1(r * 0.28)}
      />
      <path
        d={`M${f1(cx - r * 0.35)} ${f1(cy + r * 0.62)}q${f1(r * 0.5)} ${f1(-r * 0.5)} ${f1(r * 1.05)} ${f1(-r * 0.2)}`}
        className={css.swirl}
        strokeWidth={f1(r * 0.16)}
      />
      <circle cx={f1(cx)} cy={f1(cy)} r={f1(r)} fill={`url(#${shine})`} />
      <ellipse cx={f1(cx - r * 0.35)} cy={f1(cy - r * 0.4)} rx={f1(r * 0.26)} ry={f1(r * 0.16)} fill="#ffffff" opacity="0.9" />
    </g>
  )
}

// ---------------------------------------------------------------- La pista intera

export type Aim = { dir: Point; power: number }

type Props = {
  data: MarbleData
  marbles: DrawnMarble[]
  /** La biglia pronta al lancio, con il suo colore. */
  ready?: string | null
  aim?: Aim | null
  /** Le righe dalle biglie al centro, per far vedere cosa si misura. */
  lines?: boolean
  /** Una strada tratteggiata, per gli schemini. */
  path?: Point[]
  /** Solo un pezzo della pista, per gli schemini: x0, y0, x1, y1 in unità della pista. */
  focus?: [number, number, number, number]
  label: string
  /** In partita il banco sta in un disegno suo, fermo: le biglie si muovono in quello sopra e non lo fanno ridisegnare. */
  layered?: boolean
}

const POWER = ['#7bd88f', '#ffd43b', '#ff8270']
const powerColor = (p: number) => POWER[p < 0.4 ? 0 : p < 0.75 ? 1 : 2]!

/** Una mattonella di legno: larga come una delle sei assi, da y0 a y1. */
const PLANKS = Array.from({ length: 6 }, (_, i) => {
  const cuts = [FOUL, ...[0.34, 0.72].map((t) => FOUL + (LENGTH - FOUL) * (t + (((i * 5) % 6) - 2.5) * 0.05)), LENGTH]
  return cuts.slice(1).map((y1, n) => ({ x: -HALF + (i * HALF) / 3, y0: cuts[n]!, y1, tone: (i * 2 + n) % 3 }))
}).flat()
const TONES = ['#f3c98b', '#eebf7d', '#f8d39c']
const PLANK = HALF / 3
const STAR = ([cx, cy]: Point, r: number): Point[] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (i * Math.PI) / 5 + Math.PI / 2
    const far = i % 2 ? r * 0.44 : r
    return [cx + Math.cos(a) * far, cy + Math.sin(a) * far]
  })
/** Le lampadine sulle sponde: posti fissi, uno ogni tanto. */
const LAMPS: Point[] = [
  ...Array.from({ length: 9 }, (_, i): Point => [-HALF - RAIL / 2, 0.6 + (i * (LENGTH - 1)) / 8]),
  ...Array.from({ length: 9 }, (_, i): Point => [HALF + RAIL / 2, 0.6 + (i * (LENGTH - 1)) / 8]),
  ...Array.from({ length: 5 }, (_, i): Point => [-HALF + ((i + 0.5) * 2 * HALF) / 5, LENGTH + RAIL / 2]),
]

/** Tutto quello che non si muove: il banco, le assi, il bersaglio dipinto e le sponde con le lampadine. */
const Table = memo(function Table({ target }: { target: Point }) {
  const front = [-0.62, -0.08] as const
  const skirt = 9
  const wide = (2 * (HALF + RAIL)) / skirt
  return (
    <>
      <Prism base={rect(-HALF - RAIL, FRONT, HALF + RAIL, LENGTH + RAIL)} z0={-0.7} z1={0} color="#9e6c41" top="#f3c98b" />
      {/* I festoni sul davanti del banco. */}
      {Array.from({ length: skirt }, (_, i) => {
        const x = -HALF - RAIL + i * wide
        return (
          <polygon
            key={i}
            points={poly([
              [x, FRONT, front[1]],
              [x + wide, FRONT, front[1]],
              [x + wide / 2, FRONT, front[0]],
            ])}
            fill={['#ffd43b', '#fbf1dc', '#e5484d'][i % 3]}
            className={css.ring}
          />
        )
      })}
      {PLANKS.map(({ x, y0, y1, tone }) => (
        <g key={`${x} ${y0}`}>
          <polygon points={flat(rect(x, y0, x + PLANK, y1))} fill={TONES[tone]} className={css.plank} />
          <Mark from={[x + PLANK * 0.34, y0 + 0.5]} to={[x + PLANK * 0.34, y1 - 0.9 - tone * 0.4]} className={css.grain} />
          <Mark from={[x + PLANK * 0.7, y0 + 1 + tone * 0.3]} to={[x + PLANK * 0.7, y1 - 0.5]} className={css.grain} />
          {[0.2, 0.8].map((t) => (
            <polygon key={t} points={flat(circle([x + PLANK * t, y1 - 0.18], 0.045, 8))} fill="#a97440" />
          ))}
        </g>
      ))}
      {/* La zona di lancio, con le freccine che dicono da che parte si va. */}
      <polygon points={flat(rect(-HALF, FRONT, HALF, FOUL))} className={css.gutter} />
      {[-0.62, 0.62].map((side) =>
        [0, 0.3, 0.6].map((up) => {
          const [x, y] = [side * HALF, FOUL - 1.15 + up]
          return (
            <polygon
              key={`${side} ${up}`}
              points={flat([
                [x - 0.32, y],
                [x, y + 0.24],
                [x + 0.32, y],
                [x + 0.32, y + 0.14],
                [x, y + 0.38],
                [x - 0.32, y + 0.14],
              ])}
              fill="#ffd43b"
              opacity={0.4 + up * 0.7}
            />
          )
        }),
      )}
      <Mark from={[-HALF, FOUL]} to={[HALF, FOUL]} className={css.line} />
      <Mark from={[-HALF, FOUL]} to={[HALF, FOUL]} className={css.foul} />
      <polygon points={flat(circle(LAUNCH, RADIUS + 0.2, 28))} fill="#ffd43b" className={css.ring} />
      <polygon points={flat(circle(LAUNCH, RADIUS + 0.1, 24))} className={css.launch} />
      {/* Il bersaglio dipinto. */}
      {[2, 1.5, 1, 0.5].map((r, i) => (
        <g key={r}>
          <polygon points={flat(circle(target, r))} fill={i % 2 ? '#fbf1dc' : '#e5484d'} className={css.ring} />
          <polygon points={flat(circle(target, r - 0.09))} className={i % 2 ? css.inner : css.innerLight} />
        </g>
      ))}
      <polygon points={flat(STAR(target, 0.36))} fill="#ffd43b" className={css.ring} />
      {/* Le sponde: quella in fondo, poi i fianchi, con l'ombra che fanno sul legno. */}
      <polygon points={flat(rect(-HALF, FRONT, -HALF + 0.22, LENGTH))} fill={INK} opacity="0.14" />
      <polygon points={flat(rect(-HALF, LENGTH - 0.25, HALF, LENGTH))} fill={INK} opacity="0.14" />
      <Prism base={rect(-HALF - RAIL, LENGTH, HALF + RAIL, LENGTH + RAIL)} z0={0} z1={RAIL_HIGH} color="#e5484d" top="#ff8270" />
      <Prism base={rect(-HALF - RAIL, FRONT, -HALF, LENGTH)} z0={0} z1={RAIL_HIGH} color="#e5484d" top="#ff8270" />
      <Prism base={rect(HALF, FRONT, HALF + RAIL, LENGTH)} z0={0} z1={RAIL_HIGH} color="#e5484d" top="#ff8270" />
      <Mark from={[-HALF - RAIL + 0.07, FRONT + 0.1]} to={[-HALF - RAIL + 0.07, LENGTH + 0.2]} z={RAIL_HIGH} className={css.edge} />
      <Mark from={[HALF + 0.07, FRONT + 0.1]} to={[HALF + 0.07, LENGTH - 0.1]} z={RAIL_HIGH} className={css.edge} />
      <Mark from={[-HALF, LENGTH + RAIL - 0.07]} to={[HALF, LENGTH + RAIL - 0.07]} z={RAIL_HIGH} className={css.edge} />
      {LAMPS.map(([x, y]) => {
        const [cx, cy] = project([x, y, RAIL_HIGH + 0.05])
        const r = (FOCAL * 0.1) / depthOf(y, RAIL_HIGH)
        return (
          <g key={`${x} ${y}`}>
            <circle cx={f1(cx)} cy={f1(cy)} r={f1(r * 2.1)} fill="#ffd43b" opacity="0.35" />
            <circle cx={f1(cx)} cy={f1(cy)} r={f1(r)} fill="#fff1b8" className={css.ring} />
          </g>
        )
      })}
    </>
  )
})

export function Track({ data, marbles, ready, aim, lines, path, focus, label, layered }: Props) {
  const id = useId().replace(/:/g, '')
  const shine = `shine${id}`
  const [x0, y0, x1, y1] = focus ?? [-HALF - RAIL, FRONT, HALF + RAIL, LENGTH + RAIL]
  const box = [
    [x0, y0, focus ? 0 : -0.7],
    [x1, y0, focus ? 0 : -0.7],
    [x0, y1, RAIL_HIGH],
    [x1, y1, RAIL_HIGH],
    [x0, y0, RAIL_HIGH],
    [x1, y0, RAIL_HIGH],
  ].map((p) => project(p as Vec3))
  const pad = focus ? 0 : 3
  const xs = box.map((p) => p[0])
  const ys = box.map((p) => p[1])
  const viewBox = [
    Math.min(...xs) - pad,
    Math.min(...ys) - pad,
    Math.max(...xs) - Math.min(...xs) + 2 * pad,
    Math.max(...ys) - Math.min(...ys) + 2 * pad,
  ]
    .map(f1)
    .join(' ')

  const things: { y: number; node: ReactNode }[] = [
    ...data.obstacles.map((o, i) => ({ y: obstacleY(o), node: <ObstacleArt key={`o${i}`} o={o} /> })),
    ...marbles.map((m) => ({ y: m.y + RADIUS, node: <MarbleArt key={`m${m.key}`} m={m} shine={shine} /> })),
  ]
  if (ready)
    things.push({
      y: LAUNCH[1],
      node: <MarbleArt key="ready" m={{ x: LAUNCH[0], y: LAUNCH[1], color: ready, key: 'ready' }} shine={shine} />,
    })
  // Da lontano a vicino: quelli più avanti sulla pista si disegnano prima.
  things.sort((a, b) => b.y - a.y)

  const [tx, ty] = data.target
  let arrow: ReactNode = null
  if (aim && aim.power > 0) {
    const [dx, dy] = aim.dir
    const len = 0.9 + 2.8 * aim.power
    const [px, py] = [-dy, dx]
    const [sx, sy] = [LAUNCH[0] + dx * (RADIUS + 0.15), LAUNCH[1] + dy * (RADIUS + 0.15)]
    const [ex, ey] = [LAUNCH[0] + dx * len, LAUNCH[1] + dy * len]
    const w = 0.1
    const h = 0.32
    const [hx, hy] = [ex - dx * 0.5, ey - dy * 0.5]
    arrow = (
      <polygon
        points={flat(
          [
            [sx - px * w, sy - py * w],
            [hx - px * w, hy - py * w],
            [hx - px * h, hy - py * h],
            [ex, ey],
            [hx + px * h, hy + py * h],
            [hx + px * w, hy + py * w],
            [sx + px * w, sy + py * w],
          ],
          0.02,
        )}
        fill={powerColor(aim.power)}
        className={css.arrow}
      />
    )
  }

  const table = <Table target={data.target} />
  return (
    <>
      {layered && (
        <svg className={`${css.track} ${css.still}`} viewBox={viewBox} aria-hidden="true">
          {table}
        </svg>
      )}
      <svg className={css.track} viewBox={viewBox} role="img" aria-label={label}>
        <defs>
          <radialGradient id={shine} cx="0.35" cy="0.3" r="0.75">
            <stop offset="0" stopColor="#ffffff" stopOpacity="0.55" />
            <stop offset="0.45" stopColor="#ffffff" stopOpacity="0.08" />
            <stop offset="1" stopColor={INK} stopOpacity="0.35" />
          </radialGradient>
        </defs>
        {!layered && table}
        {path && path.length > 1 && <polyline points={flat(path, 0.03)} className={css.path} />}
        {lines &&
          marbles.map((m) => {
            const [ax, ay] = project([m.x, m.y, 0.02])
            const [bx, by] = project([tx, ty, 0.02])
            return <line key={`l${m.key}`} x1={f1(ax)} y1={f1(ay)} x2={f1(bx)} y2={f1(by)} className={css.measure} />
          })}
        {arrow}
        {things.map((t) => t.node)}
      </svg>
    </>
  )
}
