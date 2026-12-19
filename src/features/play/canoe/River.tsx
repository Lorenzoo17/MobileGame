import { memo, type ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { bedAt, duckFaces, LENGTH, obstacleX, type Canoe, type CanoeData, type Obstacle, type Side } from '../../../../shared/canoe.ts'
import { INK, Solid, type Camera, type Vec3 } from '../iso/Solid.tsx'
import css from './River.module.css'

/*
 * Il fiume, visto dall'alto e un po' da dietro: scorre verso il basso e la canoa resta vicina al pollice.
 * Il paesaggio cambia ogni tanto: bosco, canyon, neve, e poi da capo. Tutto quello che sta fermo è disegnato una volta
 * sola a pezzi di fiume; a ogni fotogramma si sposta solo il foglio sotto la canoa.
 */

const UNIT = 10
/** Quanto si guarda dall'alto: 1 sarebbe a picco. */
const TILT = 0.84
const RISE = Math.sqrt(1 - TILT ** 2)
/** Nel disegno y va verso chi guarda: è la strada lungo il fiume con il segno cambiato. */
const CAMERA: Camera = { project: ([x, y, z]) => [x * UNIT, (y * TILT - z * RISE) * UNIT], view: [0, RISE, TILT] }
const at = (x: number, y: number, z = 0) => CAMERA.project([x, -y, z])
type Spot = [x: number, y: number]
const points = (spots: Spot[], z = 0) =>
  spots
    .map(([x, y]) =>
      at(x, y, z)
        .map((n) => n.toFixed(2))
        .join(),
    )
    .join(' ')

/** Un numero fra 0 e 1 sempre uguale per lo stesso posto: gli alberi sono gli stessi anche rivedendo la partita. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

// ---------------------------------------------------------------- I colori del paesaggio

type Land = { grass: string; patch: string; wall: string }
const LANDS: Land[] = [
  { grass: '#86d67f', patch: '#6cc46d', wall: '#b5804f' },
  { grass: '#f7cb87', patch: '#ebb265', wall: '#c9713f' },
  { grass: '#eff4ff', patch: '#d5e1f8', wall: '#a7b9e2' },
]
/** Ogni quanti metri cambia il paesaggio, e in quanti sfuma in quello dopo. */
const STAGE = 120
const FADE = 14
const landAt = (y: number) => Math.floor(Math.max(0, y) / STAGE) % LANDS.length

const mix = (a: string, b: string, t: number) => {
  const part = (c: string, i: number) => parseInt(c.slice(i, i + 2), 16)
  return `rgb(${[1, 3, 5].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)).join()})`
}
const colorAt = (y: number, key: keyof Land) => {
  const t = Math.max(0, 1 - (STAGE - (Math.max(0, y) % STAGE)) / FADE)
  return mix(LANDS[landAt(y)]![key], LANDS[landAt(Math.max(0, y) + STAGE)]![key], t)
}

// ---------------------------------------------------------------- Il letto e le sponde

/** Un pezzo di fiume. Si accavallano appena, se no fra l'uno e l'altro si vedrebbe una riga. */
const PIECE = 12
/** Quanto sono alte le sponde. */
const BANK = 0.5
const EDGE = 22

const Ground = memo(function Ground({ data, n }: { data: CanoeData; n: number }) {
  const [from, to] = [n * PIECE - 0.2, (n + 1) * PIECE + 0.2]
  const beds = Array.from({ length: PIECE + 1 }, (_, i) => {
    const y = from + ((to - from) * i) / PIECE
    return { y, ...bedAt(data, y) }
  })
  const id = `fiume${n}`
  const [, top] = at(0, to)
  const [, bottom] = at(0, from)
  return (
    <>
      {(['grass', 'wall'] as const).map((key) => (
        <linearGradient key={key} id={id + key} gradientUnits="userSpaceOnUse" x1={0} y1={bottom} x2={0} y2={top}>
          <stop offset="0" stopColor={colorAt(from, key)} />
          <stop offset="1" stopColor={colorAt(to, key)} />
        </linearGradient>
      ))}
      {([-1, 1] as const).map((s) => {
        const edge = beds.map(({ y, center, half }): Spot => [center + s * half, y])
        const land: Spot[] = [...edge, [beds.at(-1)!.center + s * EDGE, to], [beds[0]!.center + s * EDGE, from]]
        return (
          <g key={s}>
            <polyline points={points(edge)} className={css.foam} />
            <polygon points={points(land)} fill={`url(#${id}wall)`} />
            <polyline points={points(edge)} className={css.shore} />
            <polygon points={points(land, BANK)} fill={`url(#${id}grass)`} />
            <polyline points={points(edge, BANK)} className={css.shore} />
            {Array.from({ length: 5 }, (_, i) => {
              const seed = n * 41 + i * 5 + s
              const y = n * PIECE + (i + chance(seed)) * (PIECE / 5)
              const { center, half } = bedAt(data, y)
              const [x, py] = at(center + s * (half + 0.9 + chance(seed + 2) * 5), y, BANK)
              return <ellipse key={i} cx={x} cy={py} rx={3 + chance(seed + 4) * 4} ry={1.8} fill={colorAt(y, 'patch')} />
            })}
          </g>
        )
      })}
      {/* Le increspature: ferme nell'acqua, fanno vedere quanto si va veloci. */}
      {Array.from({ length: 7 }, (_, i) => {
        const y = n * PIECE + (i + chance(n * 31 + i)) * (PIECE / 7)
        const { center, half } = bedAt(data, y)
        const [x, py] = at(center + (chance(n * 17 + i * 3) * 2 - 1) * (half - 1.1), y)
        const w = 3 + chance(n + i * 7) * 4
        return <path key={i} d={`M ${x - w} ${py} q ${w / 2} -1.6 ${w} 0 t ${w} 0`} className={css.ripple} />
      })}
    </>
  )
})

// ---------------------------------------------------------------- Quello che sta sulle sponde

const Pine = ({ snow = false }: { snow?: boolean }) => (
  <>
    <ellipse cx={1} cy={0.6} rx={7} ry={3.6} className={css.shade} />
    <path d="M -1.4 0 V -5 H 1.4 V 0 Z" fill="#8a5a34" className={css.ink} />
    <path d="M -7 -4 L 0 -15 L 7 -4 Q 0 -1.4 -7 -4 Z" fill={snow ? '#4d9c8f' : '#2f9e6b'} className={css.ink} />
    <path d="M -5.4 -10.5 L 0 -21 L 5.4 -10.5 Q 0 -8 -5.4 -10.5 Z" fill={snow ? '#ffffff' : '#3cb57b'} className={css.ink} />
  </>
)
const Tree = () => (
  <>
    <ellipse cx={1} cy={0.6} rx={7.4} ry={3.8} className={css.shade} />
    <path d="M -1.5 0 V -7 H 1.5 V 0 Z" fill="#8a5a34" className={css.ink} />
    <circle cx={0} cy={-11.5} r={7.2} fill="#46b96c" className={css.ink} />
    <path d="M -4 -14.5 Q -2.4 -17 0.6 -16.8" className={css.gloss} />
  </>
)
const CACTUS = 'M 0 0 V -15 M 0 -5 H 5 V -10 M 0 -7.5 H -5 V -12'
const Cactus = () => (
  <>
    <ellipse cx={1} cy={0.4} rx={5.6} ry={2.8} className={css.shade} />
    <path d={CACTUS} className={css.cactusEdge} />
    <path d={CACTUS} className={css.cactus} />
  </>
)
const Mound = ({ color }: { color: string }) => (
  <>
    <ellipse cx={1} cy={0.4} rx={7} ry={3} className={css.shade} />
    <path d="M -6.4 0 Q -6.8 -6 -2.6 -7.4 Q 0.6 -9.6 3.4 -6.8 Q 7 -5.4 6.4 0 Q 0 2.4 -6.4 0 Z" fill={color} className={css.ink} />
  </>
)
/** Cosa cresce in ogni paesaggio. */
const PLANTS: ReactNode[][] = [
  [<Tree />, <Pine />, <Tree />, <Mound color="#5bc274" />],
  [<Cactus />, <Mound color="#e08a52" />, <Cactus />, <Mound color="#d97b48" />],
  [<Pine snow />, <Mound color="#ffffff" />, <Pine snow />, <Pine snow />],
]

const SIGN_EVERY = 50
/** Gli alberi e i cartelli dei metri di un pezzo di fiume, dal più lontano al più vicino. */
const Scenery = memo(function Scenery({ data, n }: { data: CanoeData; n: number }) {
  const items: { y: number; node: ReactNode }[] = []
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) {
      const seed = n * 53 + i * 7 + (s > 0 ? 29 : 0)
      const y = n * PIECE + (i + chance(seed)) * (PIECE / 5)
      // I cartelli, sulla sponda sinistra, vogliono spazio.
      if (s < 0 && Math.abs(y - Math.round(y / SIGN_EVERY) * SIGN_EVERY) < 2.4) continue
      const { center, half } = bedAt(data, y)
      const [x, py] = at(center + s * (half + 1.1 + chance(seed + 1) * 4.6), y, BANK)
      const kinds = PLANTS[landAt(y + FADE / 2)]!
      items.push({
        y,
        node: (
          <g key={`${s}${i}`} transform={`translate(${x} ${py}) scale(${0.85 + chance(seed + 2) * 0.4})`}>
            {kinds[Math.floor(chance(seed + 3) * kinds.length)]}
          </g>
        ),
      })
    }
  const sign = Math.ceil((n * PIECE) / SIGN_EVERY) * SIGN_EVERY
  if (sign > 0 && sign < (n + 1) * PIECE && sign <= LENGTH) {
    const { center, half } = bedAt(data, sign)
    const [x, py] = at(center - half - 1.3, sign, BANK)
    items.push({
      y: sign,
      node: (
        <g key="metri" transform={`translate(${x} ${py})`}>
          <path d="M -1.1 0 V -8 H 1.1 V 0 Z" fill="#8a5a34" className={css.ink} />
          <rect x={-9.5} y={-17} width={19} height={10} rx={2.4} fill="#ffd43b" className={css.ink} />
          <text x={0} y={-9.2} className={css.metres}>
            {sign}
          </text>
        </g>
      ),
    })
  }
  return <>{items.sort((a, b) => b.y - a.y).map((item) => item.node)}</>
})

// ---------------------------------------------------------------- Gli ostacoli

/** Un pezzo con il fondo e il piano sopra, anche più piccolo: si vedono il piano e i lati verso chi guarda. */
function Block({ base, top = base, z1, color }: { base: Spot[]; top?: Spot[]; z1: number; color: string }) {
  const sides = base.flatMap(([x, y], i) => {
    const j = (i + 1) % base.length
    const [nx, ny] = base[j]!
    // I punti vanno in senso orario visti dall'alto: un lato guarda verso chi gioca se va da destra a sinistra.
    if (nx >= x) return []
    const quad = [at(x, y), at(nx, ny), at(top[j]![0], top[j]![1], z1), at(top[i]![0], top[i]![1], z1)]
    return [<polygon key={i} points={quad.map((p) => p.join()).join(' ')} />]
  })
  return (
    <>
      <g fill={color} className={css.ink}>
        {sides}
      </g>
      <g className={css.side}>{sides}</g>
      <polygon points={points(top, z1)} fill={color} className={css.ink} />
    </>
  )
}

/** Il colore dei sassi in ogni paesaggio. */
const ROCKS = ['#b7aede', '#e0936a', '#a9c9ee']
const Rock = memo(function Rock({ x, y, half }: Obstacle) {
  const ring = (r: number) =>
    Array.from({ length: 9 }, (_, i): Spot => {
      const a = -(i / 9) * 2 * Math.PI
      const bump = r * (0.92 + 0.12 * chance(x * 3 + y + i))
      return [x + Math.cos(a) * bump, y + Math.sin(a) * bump]
    })
  const [cx, cy] = at(x, y)
  const foam = (half + 0.28) * UNIT
  return (
    <>
      <ellipse cx={cx} cy={cy + 0.6} rx={foam} ry={foam * TILT} className={css.splash} />
      <Block base={ring(half)} top={ring(half * 0.68)} z1={0.35 + half * 0.6} color={ROCKS[landAt(y)]!} />
    </>
  )
})

const LOG = 0.3
const Log = memo(function Log({ x, y, half }: Obstacle) {
  // Due mezzi tondi alle estremità, in senso orario.
  const outline = (r: number) =>
    [1, -1].flatMap((s) =>
      Array.from({ length: 5 }, (_, i): Spot => {
        const a = Math.PI / 2 - (i / 4) * Math.PI
        return [x + s * (half - LOG + Math.cos(a) * r), y + s * Math.sin(a) * r]
      }),
    )
  const knots = Array.from({ length: Math.max(1, Math.floor(half * 1.6)) }, (_, i) => x - half + 0.6 + i * 1.15)
  return (
    <>
      <polygon points={points(outline(LOG + 0.26))} className={css.splash} />
      <Block base={outline(LOG)} z1={0.5} color="#c07f47" />
      {knots.map((k) => {
        const [kx, ky] = at(k, y, 0.5)
        return <path key={k} d={`M ${kx} ${ky - 0.8} h 5 M ${kx + 2} ${ky + 1} h 4`} className={css.grain} />
      })}
    </>
  )
})

const DUCK = 'M -6 -2.6 Q -7.4 -5.4 -6 -5.8 Q -4 -3.8 0.6 -4.4 H 4.6 Q 6 2.6 0 2.8 Q -5.2 2.8 -6 -2.6 Z'
function Duck({ obstacle, tick }: { obstacle: Obstacle; tick: number }) {
  const [x, y] = at(obstacleX(obstacle, tick), obstacle.y)
  return (
    <g transform={`translate(${x} ${y + Math.sin(tick / 14) * 0.5})`}>
      <ellipse cx={0} cy={1.6} rx={7} ry={3.2} className={css.splash} />
      <g transform={`scale(${duckFaces(obstacle, tick)} 1)`}>
        <path d={DUCK} fill="#ffd43b" className={css.ink} />
        <path d="M 5.8 -8 L 9.4 -7 L 5.8 -5.6 Z" fill="#ff8a3d" className={css.ink} />
        <circle cx={3} cy={-7.6} r={3.5} fill="#ffd43b" className={css.ink} />
        <circle cx={4.1} cy={-8.2} r={0.7} fill={INK} />
        <path d="M -3 -1.8 Q -0.6 0.8 2 -1.4" className={css.wing} />
      </g>
    </g>
  )
}

function Item({ obstacle, tick }: { obstacle: Obstacle; tick: number }) {
  if (obstacle.kind === 'papera') return <Duck obstacle={obstacle} tick={tick} />
  return obstacle.kind === 'tronco' ? <Log {...obstacle} /> : <Rock {...obstacle} />
}

// ---------------------------------------------------------------- La canoa

/** Lo scafo visto da sopra, in senso orario: di lato e in avanti dal suo centro. */
const HULL: Spot[] = [
  [0, 1.24],
  [0.26, 0.86],
  [0.41, 0.36],
  [0.43, 0],
  [0.41, -0.36],
  [0.26, -0.86],
  [0, -1.24],
  [-0.26, -0.86],
  [-0.41, -0.36],
  [-0.43, 0],
  [-0.41, 0.36],
  [-0.26, 0.86],
]

export type Paddler = {
  canoe: Canoe
  color: string
  shape: AvatarShape
  /** L'ultima pagaiata: verso dove ha girato e quanti ms fa. */
  stroke: { side: Side; ms: number } | null
  /** Da quanti ms ha sbattuto. */
  crashed?: number | null
}

const STROKE_MS = 340
const smooth = (t: number) => t * t * (3 - 2 * t)

function Boat({ canoe, color, shape, stroke, crashed = null }: Paddler) {
  const [sin, cos] = [Math.sin(canoe.angle), Math.cos(canoe.angle)]
  /** Un punto della canoa (di lato, in avanti) sul fiume. */
  const on = ([s, d]: Spot): Spot => [canoe.x + sin * d + cos * s, canoe.y + cos * d - sin * s]
  const scaled = (s: number, d: number) => HULL.map(([hs, hd]) => on([hs * s, hd * d]))

  const t = stroke ? Math.min(1, stroke.ms / STROKE_MS) : 1
  const working = t < 1
  // Per girare a sinistra si pagaia a destra.
  const hand = -(stroke?.side ?? 1)
  const grip = at(...on([hand * 0.12, 0.05]), 0.95)
  const blade = on([hand * 0.95, working ? 0.95 - 1.7 * smooth(t) : 0.35])
  const tip = at(...blade, working ? -0.05 + 2 * Math.max(0, t - 0.75) : 0.55)
  const turn = (Math.atan2(tip[1] - grip[1], tip[0] - grip[0]) * 180) / Math.PI

  const body = Array.from({ length: 8 }, (_, i): Vec3 => {
    const [x, y] = on([i & 1 ? 0.3 : -0.3, -0.2 + (i & 2 ? -0.3 : 0.3)])
    return [x, -y, i & 4 ? 1.15 : 0.35]
  })
  const shaken = crashed !== null && crashed < 420 ? Math.sin(crashed / 22) * 1.6 * (1 - crashed / 420) : 0
  const [cx, cy] = at(canoe.x, canoe.y)
  return (
    <g transform={`translate(${shaken} 0)`}>
      <polygon points={points(scaled(1.5, 1.1))} className={css.boatShade} />
      <Block base={scaled(0.8, 0.94)} top={scaled(1, 1)} z1={0.42} color="#fbf1dc" />
      <polygon points={points(scaled(0.64, 0.8), 0.42)} className={css.inside} />
      {[0.5, -0.76].map((d) => (
        <polyline key={d} points={points([on([-0.2, d]), on([0.2, d])], 0.42)} className={css.seat} style={{ stroke: color }} />
      ))}
      <Solid camera={CAMERA} verts={body} color={color} shape={shape} faces={[5, 3, 2]} strokeWidth={0.6} />
      <line x1={grip[0]} y1={grip[1]} x2={tip[0]} y2={tip[1]} className={css.poleEdge} />
      <line x1={grip[0]} y1={grip[1]} x2={tip[0]} y2={tip[1]} className={css.pole} />
      <g transform={`translate(${tip[0]} ${tip[1]}) rotate(${turn})`}>
        <rect x={-2.4} y={-1.7} width={5.6} height={3.4} rx={1.6} fill="#ff8270" className={css.ink} />
      </g>
      {crashed !== null && crashed < 700 && (
        <g transform={`translate(${cx} ${cy - 4})`} opacity={1 - crashed / 700}>
          {Array.from({ length: 9 }, (_, i) => {
            const a = (i / 9) * 2 * Math.PI
            const r = 9 + smooth(Math.min(1, crashed / 500)) * 12
            return <circle key={i} cx={Math.cos(a) * r} cy={Math.sin(a) * r * 0.8} r={2.4 - crashed / 500} className={css.drop} />
          })}
        </g>
      )}
    </g>
  )
}

/** Dove entra in acqua la pagaia quando si gira da una parte. */
export const bladeAt = ({ x, y, angle }: Canoe, side: Side): Spot => [
  x + Math.sin(angle) * 0.3 - Math.cos(angle) * side * 0.95,
  y + Math.cos(angle) * 0.3 + Math.sin(angle) * side * 0.95,
]

/** Il segno di una pagaiata nell'acqua: un cerchio che si allarga, fermo dov'era. */
export type Ring = { x: number; y: number; ms: number }
const RING_MS = 700

// ---------------------------------------------------------------- La scena

const [WIDTH, HEIGHT] = [98, 186]
/** Quanto sta in alto la canoa dal fondo del disegno: sotto ci va il pollice. */
const LOW = 44

type Props = {
  data: CanoeData
  paddler: Paddler
  rings?: Ring[]
  label: string
  /** Un quadretto intorno alla canoa (schemini e confronto): quanto è largo e alto. */
  near?: [width: number, height: number]
}

export function River({ data, paddler, rings = [], label, near }: Props) {
  const { canoe } = paddler
  const { tick, y } = canoe
  // Lo sguardo sta fra la canoa e dove va il fiume: così non balla a ogni pagaiata.
  const look = near ? canoe.x * 0.7 + bedAt(data, y).center * 0.3 : (canoe.x + bedAt(data, y + 4).center) / 2
  const [cx, cy] = at(look, y)
  const [w, h] = near ?? [WIDTH, HEIGHT]
  const low = near ? h * 0.32 : LOW
  const ahead = (h - low) / (UNIT * TILT) + 1
  const behind = low / (UNIT * TILT) + 3
  const [first, last] = [Math.floor((y - behind) / PIECE), Math.floor((y + ahead) / PIECE)]
  const pieces = Array.from({ length: last - first + 1 }, (_, i) => last - i)
  const seen = data.obstacles.filter((o) => o.y > y - behind && o.y < y + ahead).reverse()
  const draw = (list: Obstacle[]) => list.map((o) => <Item key={`${o.y} ${o.x}`} obstacle={o} tick={tick} />)
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio={near ? 'xMidYMid slice' : 'xMidYMax slice'}
      className={css.scene}
      role="img"
      aria-label={label}
    >
      <g transform={`translate(${(w / 2 - cx).toFixed(2)} ${(h - low - cy).toFixed(2)})`}>
        {pieces.map((n) => (
          <Ground key={n} data={data} n={n} />
        ))}
        {rings.map((ring) => {
          const k = ring.ms / RING_MS
          if (k >= 1) return null
          const [rx, ry] = at(ring.x, ring.y)
          const r = 2 + k * 6
          return <ellipse key={`${ring.x} ${ring.y}`} cx={rx} cy={ry} rx={r} ry={r * TILT} className={css.ring} opacity={1 - k} />
        })}
        {pieces.map((n) => (
          <Scenery key={n} data={data} n={n} />
        ))}
        {draw(seen.filter((o) => o.y > y))}
        <Boat {...paddler} />
        {draw(seen.filter((o) => o.y <= y))}
      </g>
    </svg>
  )
}
