import { memo, type CSSProperties, type ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  aheadOf,
  firstFrom,
  sideOf,
  speedAt,
  TAXI,
  VIEW,
  type Lane,
  type Obstacle,
  KINDS,
  type RoadData,
  type Trip,
} from '../../../../shared/road.ts'
import { silhouetteOf } from '../../../components/Avatar.tsx'
import { ARROW, Car, Gate, OBSTACLE, SIDE, type Art } from './art.tsx'
import { chance, LOOK_LONG, lookAt, sightsAt, type LookName } from './look.ts'
import css from './Road.module.css'

/*
 * La strada disegnata, per i riquadri piccoli: le regole, dove ci si è fermati, il confronto. Il gioco è in 3D (RoadScene).
 * Si vede da dietro la macchina, in prospettiva. Ogni cosa ha una grandezza s: 1 accanto alla macchina, più
 * piccola lontano, 0 all'orizzonte. Con s si trovano anche il posto sullo schermo e la curva della strada.
 * --u è quanto è larga una corsia accanto alla macchina, --g quanto spazio c'è fra l'orizzonte e la macchina.
 * La strada è un disegno solo; ostacoli e alberi sono figurine che la scheda grafica sposta e ingrandisce.
 */

const DEPTH = 16
/** Fin dove si vedono le cose ferme, in metri. */
const FAR_AWAY = 200
const NEAREST = 1.75
const scaleOf = (ahead: number) => DEPTH / (ahead + DEPTH)
const f = (n: number) => n.toFixed(3)

/** Quanto è spostata di lato la strada all'orizzonte: appena un po', così resta sempre al centro dello schermo. */
const bendAt = (y: number) => 0.16 * Math.sin(y / 170)
/** Quanto si è girato il paesaggio lontano: segue le curve. */
const headingAt = (y: number) => 0.95 * (1 - Math.cos(y / 170))
const across = (x: number, s: number, bend: number) => x * s + bend * (1 - s) * (1 - s)

// ---------------------------------------------------------------- Il cielo e quello che c'è in fondo

const hills = (color: string, tall: number, seed: number) => {
  const top = Array.from({ length: 41 }, (_, i) => {
    const t = (i / 40) * Math.PI * 2
    return `${i * 20},${f(40 - tall * (0.55 + 0.3 * Math.sin(t * 2 + seed) + 0.15 * Math.sin(t * 5 + seed * 2)))}`
  })
  return <polygon points={`0,41 ${top.join(' ')} 800,41`} fill={color} />
}
const wheelAt = (x: number, color: string) => (
  <g transform={`translate(${x} 20)`} stroke={color} fill="none">
    <circle r="15" strokeWidth="1.6" />
    <path d="M-15 0H15M0 -15V15M-10.6 -10.6L10.6 10.6M-10.6 10.6L10.6 -10.6M-7 21L0 0L7 21" strokeWidth="1" />
    {Array.from({ length: 8 }, (_, i) => (
      <circle
        key={i}
        cx={f(Math.cos((i * Math.PI) / 4) * 15)}
        cy={f(Math.sin((i * Math.PI) / 4) * 15)}
        r="2.4"
        stroke="none"
        fill={['#ffd43b', '#ff8270', '#4be0b0', '#74ccff'][i % 4]}
      />
    ))}
  </g>
)
/** Quello che si vede in fondo; il disegno si ripete di fianco a sé stesso. */
const FAR: Record<LookName, ReactNode> = {
  mare: (
    <>
      {hills('#7cc7b0', 15, 0)}
      {hills('#63b88f', 8, 2)}
      {wheelAt(560, '#ffffff')}
      {[90, 330].map((x) => (
        <path key={x} d={`M${x} 38l0 -14l9 12zM${x - 6} 38h17l-3 3h-11z`} fill="#ffffff" />
      ))}
    </>
  ),
  campagna: (
    <>
      {hills('#e79a7c', 24, 1)}
      {hills('#c98a5e', 13, 3)}
      {[210, 640].map((x) => (
        <g key={x} transform={`translate(${x} 34)`}>
          <path d="M-5 0L-3 -15H3L5 0Z" fill="#fff4e0" />
          <path d="M0 -15L11 -21M0 -15L-11 -9M0 -15L6 -4M0 -15L-6 -26" stroke="#8a4a3c" strokeWidth="1.8" strokeLinecap="round" />
        </g>
      ))}
    </>
  ),
  fiera: (
    <>
      {hills('#5a3f98', 20, 4)}
      {wheelAt(190, '#ffd43b')}
      {wheelAt(610, '#ffa6d5')}
      {hills('#40307a', 9, 1)}
      {[60, 120, 270, 330, 400, 470, 540, 700, 760].map((x) => (
        <circle key={x} cx={x} cy={33 + (x % 4)} r="1.3" fill="#ffe27a" />
      ))}
    </>
  ),
}
const Backdrop = memo(function Backdrop({ name }: { name: LookName }) {
  return (
    <svg viewBox="0 0 1600 41" preserveAspectRatio="none">
      {FAR[name]}
      <g transform="translate(800 0)">{FAR[name]}</g>
    </svg>
  )
})
const CLOUDS = (
  <svg viewBox="0 0 400 100" preserveAspectRatio="xMidYMid slice">
    {[
      [60, 42, 1],
      [215, 66, 0.7],
      [330, 34, 0.9],
    ].map(([x, y, k]) => (
      <g key={x} transform={`translate(${x} ${y}) scale(${k})`} fill="#ffffff">
        <ellipse rx="34" ry="8" />
        <ellipse cx="-9" cy="-7" rx="15" ry="10" />
        <ellipse cx="10" cy="-5" rx="13" ry="8" />
      </g>
    ))}
  </svg>
)

/** Il cielo con le colline in fondo: sta dietro anche alla strada in 3D. */
export const Sky = memo(function Sky({ y }: { y: number }) {
  const heading = headingAt(y) * 9
  return (
    <>
      {sightsAt(y).map(({ look: { name }, sight }) => (
        <div key={name} className={`${css.sky} ${css[name]}`} style={{ opacity: sight }}>
          <div className={css.sun} />
          {name !== 'fiera' && <div className={css.clouds}>{CLOUDS}</div>}
          <div className={css.far} style={{ transform: `translate3d(${f(-(((heading % 50) + 50) % 50))}%, 0, 0)` }}>
            <Backdrop name={name} />
          </div>
        </div>
      ))}
    </>
  )
})

// ---------------------------------------------------------------- La strada

/** Un pezzo di terra fra due distanze, largo da a a b (in corsie): i lati seguono la curva. */
function strip(near: number, far: number, a: number, b: number, bend: number) {
  const [s0, s1] = [Math.min(NEAREST, scaleOf(Math.max(-DEPTH * 0.6, near))), scaleOf(far)]
  const x = (at: number, s: number) => `${f(across(at, s, bend))} ${f(s)}`
  return `M${x(a, s0)}L${x(a, s1)}L${x(b, s1)}L${x(b, s0)}Z`
}
/** Tutta la strada da a a b, dall'orizzonte ai piedi dello schermo. */
function ribbon(a: number, b: number, bend: number) {
  const steps = [0, 0.04, 0.09, 0.16, 0.25, 0.36, 0.5, 0.7, 1, NEAREST]
  const x = (at: number) => (s: number) => `${f(across(at, s, bend))} ${f(s)}`
  return `M${steps.map(x(a)).join('L')}L${steps.toReversed().map(x(b)).join('L')}Z`
}
/** I pezzi che si ripetono: uno ogni every metri, lunghi long. */
function repeat(y: number, every: number, long: number, a: number, b: number, bend: number) {
  let d = ''
  for (let at = Math.floor((y - 6) / every) * every - y; at < FAR_AWAY; at += every)
    if (at + long > -6) d += strip(at, at + long, a, b, bend)
  return d
}
const EDGE = 1.52
function Asphalt({ y, chosen }: { y: number; chosen: Lane | null }) {
  const bend = bendAt(y)
  return (
    <svg className={css.road} viewBox={`-6 0 12 ${NEAREST}`} preserveAspectRatio="none">
      {sightsAt(y).map(({ look, sight }) => (
        <g key={look.name} opacity={sight}>
          <path d={`M-6 0H6V${NEAREST}H-6Z`} fill={look.ground} />
          <path d={repeat(y, 16, 8, -40, 40, bend)} fill={look.band} />
          {look.name === 'mare' && (
            <>
              <path d={ribbon(-60, -2, bend)} fill="#ffe3a8" />
              <path d={ribbon(-60, -3.6, bend)} fill="#ffffff" />
              <path d={ribbon(-60, -3.75, bend)} fill="#3fb4e6" />
            </>
          )}
        </g>
      ))}
      <path d={ribbon(-EDGE - 0.16, EDGE + 0.16, bend)} fill="#fff4e0" />
      <path d={repeat(y, 6, 3, -EDGE - 0.16, -EDGE, bend) + repeat(y, 6, 3, EDGE, EDGE + 0.16, bend)} fill="#ff5a4e" />
      <path d={ribbon(-EDGE, EDGE, bend)} fill="#5b4f95" />
      <path d={repeat(y, 16, 8, -EDGE, EDGE, bend)} fill="#625699" />
      {chosen !== null && <path d={ribbon(chosen - 1.46, chosen - 0.54, bend)} fill="#ffffff" opacity="0.13" />}
      <path d={repeat(y, 8, 4, -0.535, -0.465, bend) + repeat(y, 8, 4, 0.465, 0.535, bend)} fill="#ffffff" />
    </svg>
  )
}

// ---------------------------------------------------------------- Le figurine

type FigureProps = { x: number; ahead: number; bend: number; view?: number; art: Art; children?: ReactNode }
/** Mette un disegno a terra, a tanti metri dalla macchina. In fondo alla vista spunta crescendo, sempre nitido. */
function place(x: number, ahead: number, bend: number, view = FAR_AWAY): CSSProperties {
  const s = scaleOf(ahead)
  const grown = s * Math.max(0, Math.min(1, (view - ahead) / 25))
  return {
    transform: `translate3d(calc(var(--u) * ${f(across(x, s, bend))}), calc(var(--g) * ${f(s)}), 0) scale(${f(grown)})`,
    zIndex: Math.round(s * 1000),
  }
}
const Drawing = memo(function Drawing({ art: { w, h, art } }: { art: Art }) {
  return (
    <svg
      className={css.drawing}
      viewBox={`${-w / 2} ${-h} ${w} ${h + 8}`}
      style={{ width: `calc(var(--u) * ${w / 100})`, height: `calc(var(--u) * ${(h + 8) / 100})` }}
    >
      {art}
    </svg>
  )
})
const Figure = ({ x, ahead, bend, view, art, children }: FigureProps) => (
  <div className={css.figure} style={place(x, ahead, bend, view)}>
    <Drawing art={art} />
    {children}
  </div>
)

const BALL: Art = OBSTACLE.pallone
/** Ogni quanti metri di strada il pallone tocca terra. */
const HOP = 9
function ObstacleAt({ data, obstacle, y, bend }: { data: RoadData; obstacle: Obstacle; y: number; bend: number }) {
  const [kind, lane, meet, from] = obstacle
  const ahead = aheadOf(obstacle, y)
  const x = sideOf(obstacle, y, data.pace) - 1
  if (kind === 'pallone') {
    const t = ahead / HOP - Math.floor(ahead / HOP)
    const up = 4 * t * (1 - t) * 0.5
    return (
      <div className={css.figure} style={place(x, ahead, bend, VIEW)}>
        <i className={css.shade} style={{ transform: `scale(${f(1 - up * 0.6)})` }} />
        <div className={css.hop} style={{ transform: `translate3d(0, calc(var(--u) * ${f(-up)}), 0) rotate(${f(ahead * 14)}deg)` }}>
          <Drawing art={BALL} />
        </div>
      </div>
    )
  }
  const left = (meet - y) / speedAt(data.pace, y)
  const arrow = from !== undefined && left < TAXI.arrow && left > TAXI.done
  // Anche da lontano la freccia si deve vedere bene.
  const grown = Math.max(1, 0.45 / scaleOf(ahead))
  return (
    <Figure x={x} ahead={ahead} bend={bend} view={KINDS[kind].closing === 1 ? FAR_AWAY : VIEW} art={OBSTACLE[kind]}>
      {arrow && (
        <span
          className={css.arrow}
          style={{ scale: `${f(lane < from ? -grown : grown)} ${f(grown)}`, opacity: Math.floor(left * 5) % 2 ? 0.5 : 1 }}
        >
          {ARROW}
        </span>
      )}
    </Figure>
  )
}

/** Ogni quanti metri c'è qualcosa ai lati della strada, e un arco che dice quanta strada si è fatta. */
const SIDE_EVERY = 13
const GATE_EVERY = LOOK_LONG
const GateAt = memo(function GateAt({ metres }: { metres: number }) {
  return (
    <div className={css.gate}>
      <Gate text={`${metres.toLocaleString('it-IT')} m`} />
    </div>
  )
})

// ---------------------------------------------------------------- La scena

const Driver = memo(function Driver({ color, shape }: { color: string; shape: AvatarShape }) {
  return <Car color={color} driver={silhouetteOf(shape)} />
})
const STAR = 'M0 -10L2.6 -3.4L9.6 -3L4.2 1.4L6 8.2L0 4.4L-6 8.2L-4.2 1.4L-9.6 -3L-2.6 -3.4Z'
const BURST = (
  <svg viewBox="-60 -60 120 120">
    {Array.from({ length: 7 }, (_, i) => (
      <path
        key={i}
        d={STAR}
        transform={`rotate(${i * 51.4}) translate(0 -42) scale(${i % 2 ? 1 : 1.4})`}
        fill={i % 2 ? '#ffffff' : '#ffd43b'}
        stroke="#1d1445"
        strokeWidth="1.8"
      />
    ))}
  </svg>
)

type Props = {
  data: RoadData
  trip: Trip
  color: string
  shape: AvatarShape
  label: string
  /** La corsia sotto al dito, che si illumina. */
  chosen?: Lane | null
  /** Da quanti ms si è schiantata; null se corre ancora. */
  crashed?: number | null
}

export function Road({ data, trip, color, shape, label, chosen = null, crashed = null }: Props) {
  const { y, x, lane } = trip
  const bend = bendAt(y)
  const turn = crashed === null ? Math.max(-1, Math.min(1, (lane - x) * 1.6)) : 0

  const things: ReactNode[] = []
  const { obstacles } = data
  for (let i = firstFrom(obstacles, y - 10); i < obstacles.length && obstacles[i]![2] < y + FAR_AWAY; i++) {
    const ahead = aheadOf(obstacles[i]!, y)
    if (ahead > -5 && ahead < (KINDS[obstacles[i]![0]].closing === 1 ? FAR_AWAY : VIEW))
      things.push(<ObstacleAt key={i} data={data} obstacle={obstacles[i]!} y={y} bend={bend} />)
  }
  for (let i = Math.floor((y - 5) / SIDE_EVERY); i * SIDE_EVERY < y + FAR_AWAY; i++) {
    const kinds = lookAt(i * SIDE_EVERY).kinds
    for (const side of [0, 1] as const) {
      const [a, b, c] = [chance(i * 2 + side), chance(i * 2 + side + 0.3), chance(i * 2 + side + 0.6)]
      if (a < 0.22) continue
      const art = SIDE[kinds[side][Math.floor(b * kinds[side].length)]!]!
      const away = EDGE + 0.35 + art.w / 200 + c * 0.7
      const ahead = i * SIDE_EVERY + a * 4 - y
      if (ahead > -5) things.push(<Figure key={`${side}${i}`} x={side ? away : -away} ahead={ahead} bend={bend} art={art} />)
    }
  }
  for (let m = Math.max(1, Math.ceil((y - 5) / GATE_EVERY)) * GATE_EVERY; m < y + FAR_AWAY; m += GATE_EVERY)
    things.push(
      <div key={`g${m}`} className={css.figure} style={place(0, m - y, bend)}>
        <GateAt metres={m} />
      </div>,
    )

  return (
    <div className={css.scene} role="img" aria-label={label}>
      <div className={`${css.stage} ${crashed !== null && crashed < 320 ? css.shaken : ''}`}>
        <Sky y={y} />
        <Asphalt y={y} chosen={chosen} />
        <div className={css.origin}>
          {things}
          <div className={css.car} style={{ transform: `translate3d(calc(var(--u) * ${f(x - 1)}), var(--g), 0)` }}>
            <div
              className={crashed === null ? css.rolling : css.bumped}
              style={{ rotate: `${f(turn * 7)}deg`, translate: `calc(var(--u) * ${f(turn * 0.03)}) 0` }}
            >
              <Driver color={color} shape={shape} />
            </div>
            {crashed !== null && <div className={css.burst}>{BURST}</div>}
          </div>
        </div>
      </div>
    </div>
  )
}
