import { memo, type ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  BALL,
  CENTRE,
  driftAt,
  firstThing,
  feelOf,
  forceAt,
  type Feel,
  hoopPoints,
  PUSH_REACH,
  SAFE_TICKS,
  SIZE,
  WIDTH,
  type Ball,
  type Hoop,
  type Kind,
  type MagnetsData,
} from '../../../../shared/magnets.ts'
import { faceOf } from '../../../components/Avatar.tsx'
import css from './Machine.module.css'

/*
 * La macchina vista di fronte. Tutto è misurato in metri di gioco: --u è quanti pixel vale un metro.
 * La pallina resta sempre alla stessa distanza dalla pulsantiera: così tutti vedono arrivare gli anelli con lo stesso
 * anticipo, qualunque sia lo schermo. A ogni fotogramma si spostano soltanto gli strati, e a spostarli ci pensa la
 * scheda grafica.
 */

/** Quanti metri si vedono sotto alla pallina. */
const AHEAD = 9.5
/** Quanto sporgono i binari dei magneti ai lati. */
const RAIL = 1.05
/** Quanti metri si vedono, in larghezza, nei riquadri piccoli: seguono la pallina. */
const CLOSE = 7.4
/** Ogni quanti metri si ripetono lo sfondo e le lampadine. */
const PATTERN = 6
const INK = '#1d1445'

const f3 = (n: number) => n.toFixed(3)
const u = (n: number) => `calc(var(--u) * ${f3(n)})`
const down = (n: number) => `translate3d(0, ${u(n)}, 0)`

// ---------------------------------------------------------------- Anelli

type Look = 'prossimo' | 'dopo' | 'preso' | 'perso'
const HOOP_COLORS: Record<Look, [tube: string, shine: string]> = {
  prossimo: ['#ffd43b', '#fff1a8'],
  dopo: ['#ffa6d5', '#ffe0f0'],
  preso: ['#4be0b0', '#c9fbe9'],
  perso: ['#6d5fb8', '#8a7dcc'],
}
/** Metà anello: quella dietro alla pallina, con il bersaglio al centro, o quella davanti. */
const HalfHoop = memo(function HalfHoop({ hoop: [x, y, half], look, front }: { hoop: Hoop; look: Look; front: boolean }) {
  const [tube, shine] = HOOP_COLORS[look]
  const ry = 0.46
  const arc = `M${-half} 0A${half} ${ry} 0 0 ${front ? 0 : 1} ${half} 0`
  return (
    <svg
      className={css.hoop}
      viewBox={`${-half - 0.4} -0.8 ${half * 2 + 0.8} 1.6`}
      style={{ left: u(x - half - 0.4), top: u(y - 0.8), width: u(half * 2 + 0.8), height: u(1.6) }}
    >
      {!front && look !== 'perso' && (
        <>
          <ellipse rx={half} ry={ry} fill={tube} opacity="0.2" />
          <ellipse rx={half * (1 - CENTRE) + 0.1} ry={ry * 0.62} fill={tube} opacity="0.6" />
        </>
      )}
      <g fill="none">
        <path d={arc} stroke={INK} strokeWidth="0.42" />
        <path d={arc} stroke={tube} strokeWidth="0.25" />
        <path d={arc} stroke={shine} strokeWidth="0.08" transform="translate(0 -0.05)" />
      </g>
    </svg>
  )
})

// ---------------------------------------------------------------- Quello che si incontra

const around = (n: number, r: number) =>
  Array.from({ length: n }, (_, i) => [Math.cos((i * 2 * Math.PI) / n) * r, Math.sin((i * 2 * Math.PI) / n) * r] as const)

const THING_ART: Record<Kind, ReactNode> = {
  // Un fungo di gomma visto da sopra, con i pallini.
  fungo: (
    <>
      <circle r="10" fill="#fff4e0" stroke={INK} strokeWidth="1.4" />
      <circle r="8" fill="#ff8270" />
      <circle r="2.5" fill="#fff4e0" />
      {around(6, 5.5).map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r="1.5" fill="#fff4e0" />
      ))}
    </>
  ),
  // Un riccio di ferro, tutto punte.
  riccio: (
    <>
      <path
        d={`M${Array.from({ length: 18 }, (_, i) => {
          const [a, r] = [(i * Math.PI) / 9, i % 2 ? 6.6 : 11.6]
          return `${f3(Math.cos(a) * r)} ${f3(Math.sin(a) * r)}`
        }).join('L')}Z`}
        fill="#f4f2ff"
        stroke={INK}
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <circle r="6.4" fill="#8a2f4a" stroke={INK} strokeWidth="1.2" />
      <path d="M-4.6 -3.4L-1 -1.4M4.6 -3.4L1 -1.4" stroke={INK} strokeWidth="1.5" strokeLinecap="round" />
      <circle cx="-2.6" cy="0" r="1.2" fill="#ffffff" />
      <circle cx="2.6" cy="0" r="1.2" fill="#ffffff" />
      <path d="M-2.4 3.6Q0 2 2.4 3.6" fill="none" stroke="#ffffff" strokeWidth="1.1" strokeLinecap="round" />
    </>
  ),
  // Un magnete blu: le frecce dicono che spinge via.
  blu: (
    <>
      <circle r="10" fill="#3d9be9" stroke={INK} strokeWidth="1.8" />
      <circle r="6.6" fill="#1f63b8" />
      {[0, 90, 180, 270].map((a) => (
        <path
          key={a}
          d="M0 -1.4V-5M-1.7 -3.6L0 -5.3L1.7 -3.6"
          transform={`rotate(${a})`}
          fill="none"
          stroke="#ffffff"
          strokeWidth="1.3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </>
  ),
}
/** Una cosa della macchina; hit cambia a ogni urto e la fa sobbalzare. */
const ThingAt = memo(function ThingAt({ kind, x, y, hit }: { kind: Kind; x: number; y: number; hit: number }) {
  const r = SIZE[kind] * 1.2
  return (
    <div className={css.thing} style={{ left: u(x - r), top: u(y - r), width: u(r * 2), height: u(r * 2) }}>
      {kind === 'blu' && <i className={css.wave} style={{ inset: u(r - PUSH_REACH) }} />}
      <svg key={hit} viewBox="-12 -12 24 24" className={hit < 0 ? '' : css.struck}>
        {THING_ART[kind]}
      </svg>
    </div>
  )
})

// ---------------------------------------------------------------- La pallina e i magneti

/** La pallina di ferro, con la faccia di chi gioca e una riga del suo colore. */
const SteelBall = memo(function SteelBall({ color, shape }: { color: string; shape: AvatarShape }) {
  return (
    <svg viewBox="-12 -12 24 24">
      <circle r="11" fill="#c9cfe6" stroke={INK} strokeWidth="1.7" />
      <path d="M-10.1 2.6A10.2 10.2 0 0 0 10.1 2.6A13 8 0 0 1 -10.1 2.6Z" fill="#8d94bd" />
      <circle r="9.3" fill="none" stroke={color} strokeWidth="1.9" />
      <g transform="scale(0.2) translate(-50 -50)">{faceOf(shape)}</g>
      <ellipse cx="-4.2" cy="-6" rx="2.8" ry="1.5" fill="#ffffff" transform="rotate(-32 -4.2 -6)" />
    </svg>
  )
})

/** Un magnete a ferro di cavallo, con le punte verso destra. */
const HORSESHOE = (
  <svg viewBox="-13 -13 26 26">
    <path
      d="M10 -10.5H-1A10.5 10.5 0 0 0 -1 10.5H10V4H-1A4 4 0 0 1 -1 -4H10Z"
      fill="#ff5a4e"
      stroke={INK}
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path d="M10 -10.5H5V-4H10ZM10 4H5V10.5H10Z" fill="#eef0fb" stroke={INK} strokeWidth="2" strokeLinejoin="round" />
    <path d="M-1 -7.6A7.6 7.6 0 0 0 -7.4 -3.4" fill="none" stroke="#ffb3a8" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
)
/** Il magnete di un lato, che corre sul binario accanto alla pallina; acceso, il suo raggio la raggiunge. */
function SideMagnet({ side, x, y, on, feel }: { side: 'left' | 'right'; x: number; y: number; on: boolean; feel: Feel }) {
  const distance = side === 'left' ? x : WIDTH - x
  return (
    <div className={`${css.magnet} ${css[side]} ${on ? css.on : ''}`} style={{ transform: down(y) }}>
      <i
        className={css.beam}
        style={{
          transform: `scaleX(${f3(distance / WIDTH)})`,
          opacity: on ? 0.35 + (0.6 * forceAt(feel, distance)) / forceAt(feel, 0) : 0,
        }}
      />
      <span>{HORSESHOE}</span>
    </div>
  )
}

// ---------------------------------------------------------------- Lo sfondo

const STAR = 'M0 -8.6L2.5 -3.3L8.3 -2.6L4.1 1.4L5.1 7.1L0 4.3L-5.1 7.1L-4.1 1.4L-8.3 -2.6L-2.5 -3.3Z'
const BOLT = 'M2 -9L-6 1.5H-0.8L-2 9L6 -1.8H0.8Z'
const PANEL = (
  <svg viewBox={`0 0 11.1 ${PATTERN * 5}`} preserveAspectRatio="xMidYMin slice">
    {Array.from({ length: 6 }, (_, k) => (
      <g key={k} transform={`translate(0 ${k * PATTERN})`}>
        <path d="M0 0L5.55 2.4L11.1 0V1.5L5.55 3.9L0 1.5Z" fill="#ffffff" opacity="0.055" />
        <path d="M0 3L5.55 5.4L11.1 3V4.5L5.55 6.9L0 4.5Z" fill="#ffffff" opacity="0.03" />
        {[
          [2.2, 4.6, 0.09],
          [8.7, 5.3, 0.07],
          [5.4, 0.9, 0.08],
          [7.4, 2.9, 0.05],
          [3.4, 2.3, 0.05],
        ].map(([x, y, r]) => (
          <circle key={x} cx={x} cy={y} r={r} fill="#ffe9b8" opacity="0.5" />
        ))}
        {/* Stelle e saette dipinte sul fondo della macchina. */}
        <path d={STAR} transform="translate(3 5.6) rotate(-12) scale(0.09)" fill="#ffffff" opacity="0.09" />
        <path d={BOLT} transform="translate(8.3 2.4) rotate(14) scale(0.1)" fill="#ffffff" opacity="0.09" />
      </g>
    ))}
  </svg>
)
const BULBS = (
  <svg viewBox={`0 0 ${RAIL} ${PATTERN * 6}`} preserveAspectRatio="none">
    {Array.from({ length: PATTERN * 6 }, (_, i) => (
      <g key={i}>
        <circle cx={RAIL / 2} cy={i + 0.5} r="0.2" fill="#ffd43b" opacity="0.3" />
        <circle cx={RAIL / 2} cy={i + 0.5} r="0.11" fill={i % 2 ? '#fff1a8' : '#ffd43b'} />
      </g>
    ))}
  </svg>
)
/** Quello che si ripete all'infinito: basta spostarlo di un giro. */
const loop = (shift: number) => down(-(((shift % PATTERN) + PATTERN) % PATTERN))

// ---------------------------------------------------------------- La scena

type Props = {
  data: MagnetsData
  ball: Ball
  color: string
  shape: AvatarShape
  label: string
  /** Un riquadro piccolo, senza la pulsantiera. */
  near?: boolean
  /** Da quanti ms sono finiti i cuori; null se gioca ancora. */
  fallen?: number | null
}

export function Machine({ data, ball, color, shape, label, near = false, fallen = null }: Props) {
  const { x, vx, vy, eye, passed, pull, tick, hurt, hit } = ball
  const flying = fallen === null
  const next = passed.length
  const drop = fallen === null ? 0 : (driftAt(data.speed, next) * fallen) / 1000 + 9 * (fallen / 1000) ** 2
  /** Dov'è la pallina sullo schermo, rispetto al suo posto di sempre. */
  const y = ball.y - eye + drop
  const above = near ? 6 : 10
  const below = near ? 7 : AHEAD + 1

  const hoops: { i: number; look: Look }[] = []
  for (let i = Math.max(0, next - 4); i < data.hoops.length && data.hoops[i]![1] < eye + below; i++)
    if (data.hoops[i]![1] > eye - above)
      hoops.push({ i, look: i < next ? (passed[i]! < 0 ? 'perso' : 'preso') : i === next ? 'prossimo' : 'dopo' })
  const things: number[] = []
  for (let i = firstThing(data.things, eye - above); i < data.things.length && data.things[i]![2] < eye + below + 2; i++) things.push(i)

  return (
    <div className={`${css.scene} ${near ? css.near : ''}`} role="img" aria-label={label}>
      <div
        className={`${css.stage} ${flying && tick - hurt < 16 ? css.shaken : ''}`}
        style={near ? { transform: `translate3d(${u(-Math.max(-RAIL, Math.min(WIDTH + RAIL - CLOSE, x - CLOSE / 2)))}, 0, 0)` } : undefined}
      >
        <div className={css.panel} style={{ transform: loop(eye * 0.6) }}>
          {PANEL}
        </div>
        <div className={css.world} style={{ transform: down(-eye) }}>
          {hoops.map(({ i, look }) => (
            <HalfHoop key={i} hoop={data.hoops[i]!} look={look} front={false} />
          ))}
          {things.map((i) => {
            const [kind, tx, ty] = data.things[i]!
            return <ThingAt key={i} kind={kind} x={tx} y={ty} hit={hit.thing === i ? hit.tick : -1} />
          })}
        </div>
        <div className={css.rail}>
          <div style={{ transform: loop(eye) }}>{BULBS}</div>
        </div>
        <div className={`${css.rail} ${css.far}`}>
          <div style={{ transform: loop(eye) }}>{BULBS}</div>
        </div>
        <SideMagnet feel={feelOf(data)} side="left" x={x} y={y} on={fallen === null && (pull & 1) > 0} />
        <SideMagnet feel={feelOf(data)} side="right" x={x} y={y} on={fallen === null && (pull & 2) > 0} />
        <div className={css.ball} style={{ transform: `translate3d(${u(x)}, ${u(y)}, 0)` }}>
          {/* La scia: dalla parte opposta a dove va, più lunga quando corre. */}
          <i
            className={css.tail}
            style={{
              transform: `rotate(${f3(Math.atan2(-vy, -vx))}rad) scaleX(${f3(Math.min(1, Math.hypot(vx, vy) / 18))})`,
              background: `linear-gradient(90deg, ${color}, transparent)`,
            }}
          />
          <div
            className={flying && tick - hurt < SAFE_TICKS ? css.hurt : ''}
            style={{ inset: u(-BALL * 1.16), transform: `rotate(${f3(vx * 1.6)}deg)` }}
          >
            <SteelBall color={color} shape={shape} />
          </div>
        </div>
        <div className={css.world} style={{ transform: down(-eye) }}>
          {hoops.map(({ i, look }) => (
            <HalfHoop key={i} hoop={data.hoops[i]!} look={look} front />
          ))}
          {hoops.map(({ i }) => {
            const how = passed[i]
            const [hx, hy] = data.hoops[i]!
            return (
              how !== undefined && (
                <b
                  key={i}
                  className={`${css.pop} ${how < 0 ? css.miss : how >= CENTRE ? css.centre : ''}`}
                  style={{ left: u(hx), top: u(hy) }}
                >
                  {how < 0 ? 'Mancato!' : how >= CENTRE ? `Centro! +${hoopPoints(how)}` : `+${hoopPoints(how)}`}
                </b>
              )
            )
          })}
        </div>
      </div>
    </div>
  )
}
