import { memo, type ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { bedAt, duckFaces, LENGTH, obstacleX, type Canoe, type CanoeData, type Obstacle, type Side } from '../../../../shared/canoe.ts'
import { Buddy } from '../fair/Buddy.tsx'
import css from './River.module.css'

/*
 * Il fiume, disegnato dall'alto e un po' da dietro: scorre verso il basso e la canoa resta vicina al pollice.
 * Il paesaggio cambia ogni tanto: bosco, canyon, neve, e poi da capo. Tutto quello che sta fermo è disegnato una volta
 * sola a pezzi di fiume; a ogni fotogramma si sposta solo il foglio sotto la canoa.
 */

const INK = '#1d1445'
const UNIT = 10
/** Quanto si guarda dall'alto: 1 sarebbe a picco. */
const TILT = 0.84
const RISE = Math.sqrt(1 - TILT ** 2)
type Spot = [x: number, y: number]
/** Un punto del fiume sul disegno: di lato, lungo la corrente e in altezza. */
const at = (x: number, y: number, z = 0): Spot => [x * UNIT, -(y * TILT + z * RISE) * UNIT]
const f2 = (n: number) => n.toFixed(2)
const points = (spots: Spot[], z = 0) => spots.map(([x, y]) => at(x, y, z).map(f2).join()).join(' ')

/** Un contorno chiuso senza spigoli che passa per questi punti. */
function blob(spots: Spot[], z = 0) {
  const p = spots.map(([x, y]) => at(x, y, z))
  const n = p.length
  const near = (a: Spot, b: Spot, c: Spot) => `${f2(a[0] + (b[0] - c[0]) / 6)} ${f2(a[1] + (b[1] - c[1]) / 6)}`
  const arcs = p.map((a, i) => {
    const [before, b, after] = [p[(i + n - 1) % n]!, p[(i + 1) % n]!, p[(i + 2) % n]!]
    return `C ${near(a, b, before)} ${near(b, a, after)} ${f2(b[0])} ${f2(b[1])}`
  })
  return `M ${f2(p[0]![0])} ${f2(p[0]![1])} ${arcs.join(' ')} Z`
}

/** Un numero fra 0 e 1 sempre uguale per lo stesso posto: gli alberi sono gli stessi anche rivedendo la partita. */
const chance = (n: number) => {
  const v = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return v - Math.floor(v)
}

// ---------------------------------------------------------------- I colori del paesaggio

type Land = { grass: string; rim: string; patch: string; wall: string }
const LANDS: Land[] = [
  { grass: '#86d67f', rim: '#a8e898', patch: '#6cc46d', wall: '#b5804f' },
  { grass: '#f7cb87', rim: '#ffe0ab', patch: '#ebb265', wall: '#c9713f' },
  { grass: '#e9f0ff', rim: '#ffffff', patch: '#cfdcf7', wall: '#9db0dd' },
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

// ---------------------------------------------------------------- L'acqua e le sponde

/** Un pezzo di fiume. Si accavallano appena, se no fra l'uno e l'altro si vedrebbe una riga. */
const PIECE = 12
const LAP = 0.25
const STEPS = 44
/** Quanto sono alte le sponde. */
const BANK = 0.5
/** Fin dove arriva la terra, di lato. */
const FAR = 22

type Part = { data: CanoeData; n: number }
/** Il bordo di una sponda lungo un pezzo di fiume, spostato verso l'acqua di quanto si vuole. */
const edgeOf = ({ data, n }: Part, s: 1 | -1, into: (y: number) => number = () => 0) =>
  Array.from({ length: STEPS + 1 }, (_, i): Spot => {
    const y = n * PIECE - LAP + ((PIECE + 2 * LAP) * i) / STEPS
    const { center, half } = bedAt(data, y)
    return [center + s * (half - into(y)), y]
  })
const SIDES = [-1, 1] as const
/** L'orlo della schiuma, un po' più largo e un po' più stretto lungo la sponda. */
const foam = (y: number) => 0.34 + 0.1 * Math.sin(y * 1.9) + 0.05 * Math.sin(y * 3.3 + 1)

/** L'acqua bassa: va tutta sotto alla schiuma, anche a quella dei pezzi vicini. */
const Shallows = memo(function Shallows(part: Part) {
  return SIDES.map((s) => <polyline key={s} points={points(edgeOf(part, s))} className={css.shallow} />)
})

const Water = memo(function Water(part: Part) {
  const { data, n } = part
  return (
    <>
      {SIDES.map((s) => (
        <g key={s}>
          <polyline points={points(edgeOf(part, s, (y) => foam(y) + 0.36))} className={css.wave} />
          <polygon points={points([...edgeOf(part, s, foam), ...edgeOf(part, s, () => -0.4).reverse()])} className={css.foam} />
        </g>
      ))}
      {/* Le scie della corrente: ferme nell'acqua, fanno vedere quanto si va veloci. */}
      {Array.from({ length: 13 }, (_, i) => {
        const y = n * PIECE + (i + chance(n * 31 + i)) * (PIECE / 13)
        const { center, half, slope } = bedAt(data, y)
        const [x, py] = at(center + (chance(n * 17 + i * 3) * 2 - 1) * (half - 1.3), y)
        const long = 5 + chance(n + i * 7) * 9
        const turn = (Math.atan(slope / TILT) * 180) / Math.PI
        return (
          <path
            key={i}
            d={`M 0 ${f2(-long / 2)} Q 2.6 0 0 ${f2(long / 2)} Q -2.6 0 0 ${f2(-long / 2)} Z`}
            transform={`translate(${f2(x)} ${f2(py)}) rotate(${f2(turn)})`}
            className={css.streak}
          />
        )
      })}
    </>
  )
})

const Banks = memo(function Banks(part: Part) {
  const { data, n } = part
  const [from, to] = [n * PIECE - LAP, (n + 1) * PIECE + LAP]
  const id = `fiume${n}`
  const [[, bottom], [, top]] = [at(0, from), at(0, to)]
  return (
    <>
      {(['grass', 'rim', 'wall'] as const).map((key) => (
        <linearGradient key={key} id={id + key} gradientUnits="userSpaceOnUse" x1={0} y1={bottom} x2={0} y2={top}>
          <stop offset="0" stopColor={colorAt(from, key)} />
          <stop offset="1" stopColor={colorAt(to, key)} />
        </linearGradient>
      ))}
      {SIDES.map((s) => {
        const edge = edgeOf(part, s)
        const land: Spot[] = [...edge, [bedAt(data, to).center + s * FAR, to], [bedAt(data, from).center + s * FAR, from]]
        return (
          <g key={s}>
            <polygon points={points(land)} fill={`url(#${id}wall)`} />
            <polyline points={points(edge)} className={css.shore} />
            <polygon points={points(land, BANK)} fill={`url(#${id}grass)`} />
            <polyline
              points={points(
                edgeOf(part, s, () => -0.24),
                BANK,
              )}
              stroke={`url(#${id}rim)`}
              className={css.rim}
            />
            <polyline points={points(edge, BANK)} className={css.shore} />
            {Array.from({ length: 5 }, (_, i) => {
              const seed = n * 41 + i * 5 + s
              const y = n * PIECE + (i + chance(seed)) * (PIECE / 5)
              const { center, half } = bedAt(data, y)
              const [x, py] = at(center + s * (half + 1.1 + chance(seed + 2) * 5), y, BANK)
              const w = 3 + chance(seed + 4) * 4
              return <ellipse key={i} cx={f2(x)} cy={f2(py)} rx={f2(w)} ry={f2(w * 0.5)} fill={colorAt(y, 'patch')} />
            })}
          </g>
        )
      })}
    </>
  )
})

// ---------------------------------------------------------------- Quello che sta sulle sponde

const Shade = ({ w }: { w: number }) => <ellipse cx={w * 0.16} cy={0.8} rx={w} ry={w * 0.42} className={css.shade} />

const Tree = ({ color, light }: { color: string; light: string }) => (
  <>
    <Shade w={8} />
    <path d="M -1.7 0.6 V -7 H 1.7 V 0.6 Q 0 1.6 -1.7 0.6 Z" fill="#9a6238" className={css.ink} />
    <path
      d="M -5.6 -5 A 4.6 4.6 0 0 1 -8 -12.6 A 5 5 0 0 1 -4.4 -18.6 A 5.4 5.4 0 0 1 4.6 -18.8 A 5 5 0 0 1 8 -12.4 A 4.6 4.6 0 0 1 5.4 -5 A 7 5 0 0 1 -5.6 -5 Z"
      fill={color}
      className={css.ink}
    />
    <path d="M -5 -13.4 A 5.6 5.6 0 0 1 1.4 -18.4" stroke={light} className={css.light} />
    <circle cx={4} cy={-10} r={0.9} fill={light} />
    <circle cx={0.6} cy={-7.6} r={0.7} fill={light} />
  </>
)

/** Un abete a tre piani; d'inverno ha la neve su ogni piano. */
const Pine = ({ snow = false }: { snow?: boolean }) => (
  <>
    <Shade w={7.4} />
    <path d="M -1.5 0.6 V -5 H 1.5 V 0.6 Q 0 1.4 -1.5 0.6 Z" fill="#8a5a34" className={css.ink} />
    {[
      [7.4, -3.4, 8.6],
      [6, -9.2, 8],
      [4.4, -14.8, 7.6],
    ].map(([w, y, h], i) => (
      <g key={i} transform={`translate(0 ${y})`}>
        <path
          d={`M ${-w!} 0 Q ${-w! * 0.4} ${-h! * 0.5} 0 ${-h!} Q ${w! * 0.4} ${-h! * 0.5} ${w!} 0 Q ${w! * 0.7} 2.2 ${w! * 0.34} 0.8 Q 0 3 ${-w! * 0.34} 0.8 Q ${-w! * 0.7} 2.2 ${-w!} 0 Z`}
          fill={snow ? '#4fa596' : ['#2b9263', '#33a470', '#3fb67e'][i]}
          className={css.ink}
        />
        {snow && (
          <path
            d={`M 0 ${-h! + 0.7} Q ${w! * 0.3} ${-h! * 0.6} ${w! * 0.5} ${-h! * 0.3} Q ${w! * 0.2} ${-h! * 0.42} 0 ${-h! * 0.16} Q ${-w! * 0.24} ${-h! * 0.44} ${-w! * 0.5} ${-h! * 0.3} Q ${-w! * 0.3} ${-h! * 0.6} 0 ${-h! + 0.7} Z`}
            fill="#ffffff"
          />
        )}
      </g>
    ))}
  </>
)

const Cactus = () => (
  <>
    <Shade w={6} />
    <path
      d="M -2.9 0.6 V -4.6 H -5 Q -8.4 -4.6 -8.4 -8 V -10.4 A 1.8 1.8 0 0 1 -4.8 -10.4 V -8.4 H -2.9 V -15.4 A 2.9 2.9 0 0 1 2.9 -15.4 V -6 H 4.6 V -9.4 A 1.8 1.8 0 0 1 8.2 -9.4 V -6 Q 8.2 -2.4 4.8 -2.4 H 2.9 V 0.6 Q 0 1.8 -2.9 0.6 Z"
      fill="#3fae74"
      className={css.ink}
    />
    <path d="M -0.9 -15 V -1 M 1.2 -14 V -4" stroke="#7fdba3" className={css.light} />
    {[0, 72, 144, 216, 288].map((a) => (
      <circle key={a} cx={0} cy={-1.5} r={1.35} transform={`translate(0 -18.4) rotate(${a})`} fill="#ff8fc7" />
    ))}
    <circle cx={0} cy={-18.4} r={1} fill="#ffd43b" />
  </>
)

/** Un masso tondo, o un mucchio di neve. */
const Mound = ({ color, light }: { color: string; light: string }) => (
  <>
    <Shade w={7} />
    <path d="M -6.6 0.4 Q -7.6 -4.8 -3.4 -6.8 Q 0 -9.4 3.6 -7 Q 7.6 -5 6.6 0.4 Q 0 2.6 -6.6 0.4 Z" fill={color} className={css.ink} />
    <path d="M -4 -3.6 Q -3.2 -6 -0.4 -6.6" stroke={light} className={css.light} />
  </>
)

/** Un ciuffo d'erba con due fiori. */
const Flowers = () => (
  <>
    <path d="M -5 0.4 Q -5 -3 -6.6 -4.4 M -3 0.4 Q -2.6 -4 -3 -6 M 0 0.6 Q 0 -3 1.4 -5 M 3 0.4 Q 3.6 -3 5.6 -4" className={css.stalk} />
    {[
      [-3.4, -7, '#ffa6d5'],
      [2, -6, '#ffffff'],
      [6, -4.4, '#ffd43b'],
    ].map(([x, y, color]) => (
      <g key={x} transform={`translate(${x} ${y})`}>
        {[0, 72, 144, 216, 288].map((a) => (
          <circle key={a} cx={0} cy={-1.3} r={1.2} transform={`rotate(${a})`} fill={String(color)} />
        ))}
        <circle r={0.9} fill={color === '#ffd43b' ? '#ff8a3d' : '#ffc94d'} />
      </g>
    ))}
  </>
)

/** Cosa cresce in ogni paesaggio. */
const PLANTS: ReactNode[][] = [
  [<Tree color="#46b96c" light="#9be8a4" />, <Pine />, <Tree color="#5cc75f" light="#b6f0a0" />, <Flowers />],
  [<Cactus />, <Mound color="#e08a52" light="#ffc596" />, <Cactus />, <Mound color="#d97b48" light="#f7b283" />],
  [<Pine snow />, <Mound color="#ffffff" light="#cfdcf7" />, <Pine snow />, <Pine snow />],
]

const SIGN_EVERY = 50
/** Gli alberi e i cartelli dei metri di un pezzo di fiume, dal più lontano al più vicino. */
const Scenery = memo(function Scenery({ data, n }: Part) {
  const items: { y: number; node: ReactNode }[] = []
  for (const s of SIDES)
    for (let i = 0; i < 5; i++) {
      const seed = n * 53 + i * 7 + (s > 0 ? 29 : 0)
      const y = n * PIECE + (i + chance(seed)) * (PIECE / 5)
      // I cartelli, sulla sponda sinistra, vogliono spazio.
      if (s < 0 && Math.abs(y - Math.round(y / SIGN_EVERY) * SIGN_EVERY) < 2.4) continue
      const { center, half } = bedAt(data, y)
      const [x, py] = at(center + s * (half + 1.2 + chance(seed + 1) * 4.6), y, BANK)
      const kinds = PLANTS[landAt(y + FADE / 2)]!
      items.push({
        y,
        node: (
          <g key={`${s}${i}`} transform={`translate(${f2(x)} ${f2(py)}) scale(${f2(0.9 + chance(seed + 2) * 0.35)})`}>
            {kinds[Math.floor(chance(seed + 3) * kinds.length)]}
          </g>
        ),
      })
    }
  const sign = Math.ceil((n * PIECE) / SIGN_EVERY) * SIGN_EVERY
  if (sign > 0 && sign < (n + 1) * PIECE && sign <= LENGTH) {
    const { center, half } = bedAt(data, sign)
    const [x, py] = at(center - half - 1.35, sign, BANK)
    items.push({
      y: sign,
      node: (
        <g key="metri" transform={`translate(${f2(x)} ${f2(py)})`}>
          <Shade w={5} />
          <path d="M -1.4 0.4 V -8 H 1.4 V 0.4 Q 0 1.2 -1.4 0.4 Z" fill="#9a6238" className={css.ink} />
          <rect x={-10} y={-18} width={20} height={11.4} rx={3} fill="#ffd43b" className={css.ink} />
          <path d="M -7.4 -15.9 H 3" stroke="#fff1ad" className={css.light} />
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

/** Il colore dei sassi in ogni paesaggio, e la loro parte in luce. */
const ROCKS = [
  ['#9d92cf', '#c3b9ea'],
  ['#cf7a4e', '#f0a679'],
  ['#8fb4e0', '#c4ddf8'],
] as const
const Rock = memo(function Rock({ x, y, half }: Obstacle) {
  const ring = (r: number, seed: number) =>
    Array.from({ length: 9 }, (_, i): Spot => {
      const a = (i / 9) * 2 * Math.PI
      const bump = r * (0.93 + 0.13 * chance(x * 3 + y + i + seed))
      return [x + Math.cos(a) * bump, y + Math.sin(a) * bump]
    })
  const tall = 0.35 + half * 0.55
  const [cx, cy] = at(x, y, tall)
  const [dark, light] = ROCKS[landAt(y)]!
  const k = half * UNIT
  // Il fianco va dalla base larga alla cima stretta.
  const sides = [
    <path key="base" d={blob(ring(half, 0))} />,
    <path key="mezzo" d={blob(ring(half * 0.94, 0), tall * 0.55)} />,
    <path key="cima" d={blob(ring(half * 0.8, 0), tall)} />,
  ]
  return (
    <>
      <path d={blob(ring(half + 0.62, 3))} className={css.swell} />
      <path d={blob(ring(half + 0.26, 5))} className={css.splash} />
      {/* Il bordo scuro gira attorno a tutto il sasso; la cima è solo più chiara. */}
      <g fill={dark} className={css.outline}>
        {sides}
      </g>
      <g fill={dark}>{sides}</g>
      <path d={blob(ring(half * 0.72, 0), tall)} fill={light} />
      <path
        d={`M ${f2(cx - k * 0.42)} ${f2(cy - k * 0.02)} Q ${f2(cx - k * 0.34)} ${f2(cy - k * 0.36)} ${f2(cx + k * 0.06)} ${f2(cy - k * 0.42)}`}
        stroke="rgb(255 255 255 / 70%)"
        className={css.light}
      />
      <path
        d={`M ${f2(cx + k * 0.3)} ${f2(cy)} l ${f2(-k * 0.14)} ${f2(k * 0.2)} l ${f2(k * 0.12)} ${f2(k * 0.16)}`}
        stroke={dark}
        className={css.light}
      />
    </>
  )
})

/** Un tronco incastrato nella sponda; free è la parte che sta in mezzo al fiume, dove si vede il taglio. */
const Log = memo(function Log({ x, y, half, free }: Obstacle & { free: 1 | -1 }) {
  const [cx, cy] = at(x, y)
  const w = half * UNIT
  const [top, low] = [-5.6, 2.7]
  const lines = Array.from({ length: Math.max(2, Math.floor(half * 2.4)) }, (_, i) => -w + 4 + i * 8.4)
  return (
    <g transform={`translate(${f2(cx)} ${f2(cy)}) scale(${free} 1)`}>
      <rect x={-w - 4} y={-5.4} width={2 * w + 8} height={13} rx={6.5} className={css.swell} />
      <rect x={-w - 1.8} y={-3} width={2 * w + 3.6} height={8.4} rx={4.2} className={css.splash} />
      <rect x={-w} y={top} width={2 * w} height={low - top} rx={3.4} fill="#c07f47" className={css.ink} />
      <path d={`M ${-w + 1.4} ${low - 2.3} H ${w - 3.4}`} className={css.under} />
      {lines
        .filter((k) => k < w - 9)
        .map((k, i) => (
          <path
            key={k}
            d={`M ${f2(k)} ${i % 2 ? -3.4 : -1.6} h ${i % 2 ? 5 : 3.6} M ${f2(k + 4)} ${i % 2 ? -0.9 : -4} h 2.6`}
            className={css.grain}
          />
        ))}
      <ellipse cx={w - 2.2} cy={(top + low) / 2} rx={2.5} ry={(low - top) / 2} fill="#f3cf96" className={css.ink} />
      <ellipse cx={w - 2.2} cy={(top + low) / 2} rx={1.2} ry={2} className={css.rings} />
      <path d={`M ${f2(w * 0.1)} ${top} q 0.4 -2.6 2.4 -3.8`} className={css.twig} />
      <path d={`M ${f2(w * 0.1 + 2.2)} ${top - 3.6} q 0.6 -4 5 -3.6 q 0 4 -5 3.6 Z`} fill="#5cc75f" className={css.thin} />
    </g>
  )
})

const DUCK = 'M 4 24 C 9 26 13 24 16 21 C 11 17 11 5 21 4 C 30 3 34 11 30 18 C 38 21 38 36 25 36 L 16 36 C 8 36 4 31 4 24 Z'
function Duck({ obstacle, tick }: { obstacle: Obstacle; tick: number }) {
  const [x, y] = at(obstacleX(obstacle, tick), obstacle.y)
  return (
    <g transform={`translate(${f2(x)} ${f2(y)})`}>
      <ellipse cx={0} cy={1.4} rx={9.4} ry={4.6} className={css.swell} />
      <ellipse cx={0} cy={1.2} rx={7.4} ry={3.2} className={css.splash} />
      <g transform={`translate(0 ${f2(Math.sin(tick / 14) * 0.5)}) scale(${duckFaces(obstacle, tick) * 0.37} 0.37) translate(-21 -33)`}>
        <path d={DUCK} fill="#ffd43b" className={css.figure} />
        <path d="M 30 9.6 Q 36 10 39 13 Q 35 17 30 16 Z" fill="#ff8a3d" className={css.figure} />
        <circle cx={24.4} cy={11} r={1.9} fill={INK} />
        <circle cx={20.4} cy={15.4} r={1.9} fill="#ff9a8a" />
        <path d="M 14 26 Q 20 33 28 25" className={css.wing} />
      </g>
    </g>
  )
}

// ---------------------------------------------------------------- La canoa

/** Mezzo scafo visto da sopra, dalla punta alla coda: di lato e in avanti dal suo centro. L'altra metà è uguale. */
const HALF_HULL: Spot[] = [
  [0, 1.32],
  [0.31, 0.92],
  [0.48, 0.4],
  [0.51, -0.1],
  [0.45, -0.62],
  [0.27, -1.04],
  [0, -1.24],
]
const HULL: Spot[] = [
  ...HALF_HULL,
  ...HALF_HULL.slice(1, -1)
    .reverse()
    .map(([s, d]): Spot => [-s, d]),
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
  const on = (s: number, d: number): Spot => [canoe.x + sin * d + cos * s, canoe.y + cos * d - sin * s]
  const hull = (s: number, d: number) => HULL.map(([hs, hd]) => on(hs * s, hd * d))
  const spot = (s: number, d: number, z: number) =>
    at(...on(s, d), z)
      .map(f2)
      .join(' ')

  const t = stroke ? Math.min(1, stroke.ms / STROKE_MS) : 1
  const working = t < 1
  // Per girare a sinistra si pagaia a destra.
  const hand = -(stroke?.side ?? 1)
  const blade = on(hand * 1.02, working ? 0.95 - 1.7 * smooth(t) : 0.4)
  const tip = at(...blade, working ? -0.05 + 2 * Math.max(0, t - 0.75) : 0.45)
  const top = at(...on(-hand * 0.3, 0.12), 1.05)
  const turn = (Math.atan2(tip[1] - top[1], tip[0] - top[0]) * 180) / Math.PI
  const long = Math.hypot(tip[0] - top[0], tip[1] - top[1])

  const shaken = crashed !== null && crashed < 420 ? Math.sin(crashed / 22) * 1.6 * (1 - crashed / 420) : 0
  const [cx, cy] = at(canoe.x, canoe.y)
  const [hx, hy] = at(...on(0, -0.12), 0.85)
  return (
    <g transform={`translate(${f2(shaken)} 0)`}>
      {/* La scia, che si allarga dietro. */}
      {crashed === null &&
        [-1, 1].map((s) => (
          <path key={s} d={`M ${spot(s * 0.3, -0.85, 0)} Q ${spot(s * 0.5, -1.4, 0)} ${spot(s * 0.95, -2.1, 0)}`} className={css.wake} />
        ))}
      <path d={blob(hull(1.5, 1.12))} className={css.swell} />
      <path d={blob(hull(1.22, 1.06))} className={css.splash} />
      <path d={blob(hull(0.9, 0.96))} fill={color} className={css.ink} />
      <path d={blob(hull(0.9, 0.96))} className={css.dim} />
      <path d={blob(hull(1, 1), 0.36)} fill={color} className={css.ink} />
      <path d={blob(hull(0.72, 0.8), 0.36)} className={css.gunwale} />
      <path d={blob(hull(0.62, 0.72), 0.36)} className={css.inside} />
      {[0.52, -0.62].map((d) => (
        <path key={d} d={`M ${spot(-0.25, d, 0.36)} L ${spot(0.25, d, 0.36)}`} className={css.seat} />
      ))}
      <g transform={`translate(${f2(hx)} ${f2(hy)}) rotate(${f2(canoe.angle * 20 + (working ? hand * 9 * Math.sin(Math.PI * t) : 0))})`}>
        <Buddy color={color} shape={shape} size={8.8} edge={0.8} />
      </g>
      <g transform={`translate(${f2(top[0])} ${f2(top[1])}) rotate(${f2(turn)})`}>
        <path d={`M 0 0 H ${f2(long - 1)}`} className={css.poleEdge} />
        <path d={`M 0 0 H ${f2(long - 1)}`} className={css.pole} />
        <path
          d={`M ${f2(long - 2.4)} -1 Q ${f2(long)} -2.5 ${f2(long + 3)} -2 Q ${f2(long + 4.8)} 0 ${f2(long + 3)} 2 Q ${f2(long)} 2.5 ${f2(long - 2.4)} 1 Z`}
          fill="#fff4e0"
          className={css.ink}
        />
        <path d={`M ${f2(long + 0.4)} -1.9 V 1.9`} className={css.band} />
        {[0.8, long * 0.5].map((h) => (
          <circle key={h} cx={f2(h)} cy={0} r={1.35} fill={color} className={css.ink} />
        ))}
      </g>
      {crashed !== null && crashed < 700 && (
        <g transform={`translate(${f2(cx)} ${f2(cy - 4)})`} opacity={1 - crashed / 700}>
          {Array.from({ length: 11 }, (_, i) => {
            const a = (i / 11) * 2 * Math.PI
            const r = 9 + smooth(Math.min(1, crashed / 500)) * (12 + 4 * chance(i))
            return (
              <path
                key={i}
                d="M 3.4 0 Q 0 2.2 -1.6 1.4 Q -3 0 -1.6 -1.4 Q 0 -2.2 3.4 0 Z"
                transform={`translate(${f2(Math.cos(a) * r)} ${f2(Math.sin(a) * r * 0.85)}) rotate(${f2((a * 180) / Math.PI)})`}
                className={css.drop}
              />
            )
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
function Wave({ x, y, ms }: Ring) {
  const k = ms / RING_MS
  if (k >= 1) return null
  const [cx, cy] = at(x, y)
  const r = 2 + k * 6
  return <ellipse cx={f2(cx)} cy={f2(cy)} rx={f2(r)} ry={f2(r * TILT)} className={css.ring} opacity={1 - k} />
}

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
  const key = (o: Obstacle) => `${o.y} ${o.x}`
  // I tronchi galleggiano bassi: stanno sotto alle sponde in cui sono incastrati, e sotto alla canoa.
  const standing = (list: Obstacle[]) =>
    list.map((o) =>
      o.kind === 'papera' ? <Duck key={key(o)} obstacle={o} tick={tick} /> : o.kind === 'sasso' ? <Rock key={key(o)} {...o} /> : null,
    )
  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio={near ? 'xMidYMid slice' : 'xMidYMax slice'}
      className={css.scene}
      role="img"
      aria-label={label}
    >
      <g transform={`translate(${f2(w / 2 - cx)} ${f2(h - low - cy)})`}>
        {pieces.map((n) => (
          <Shallows key={n} data={data} n={n} />
        ))}
        {pieces.map((n) => (
          <Water key={n} data={data} n={n} />
        ))}
        {rings.map((ring) => (
          <Wave key={`${ring.x} ${ring.y}`} {...ring} />
        ))}
        {seen.map((o) => o.kind === 'tronco' && <Log key={key(o)} {...o} free={o.x > bedAt(data, o.y).center ? -1 : 1} />)}
        {pieces.map((n) => (
          <Banks key={n} data={data} n={n} />
        ))}
        {pieces.map((n) => (
          <Scenery key={n} data={data} n={n} />
        ))}
        {standing(seen.filter((o) => o.y > y))}
        <Boat {...paddler} />
        {standing(seen.filter((o) => o.y <= y))}
      </g>
    </svg>
  )
}
