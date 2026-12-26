import type { ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { HOOP_R, hookAt, PAD, START, type HookKind, type SwingData } from '../../../../shared/swing.ts'
import { faceOf, silhouetteOf } from '../../../components/Avatar.tsx'
import { INK, lookAt, ROPE } from './look.ts'

/*
 * Il tendone disegnato, per i riquadri piccoli: le regole, la fine del volo, il confronto. Il gioco è in 3D (TentScene).
 * Un'unità è un metro; nel disegno l'altezza va verso il basso, quindi y si scrive col segno meno.
 */

export type Picture = { x: number; y: number; lean: number; hook: number | null; tick: number; popped: number[]; down: boolean }

const ring = (color: string) => (
  <>
    <circle r=".4" fill="none" stroke={INK} strokeWidth=".42" />
    <circle r=".4" fill="none" stroke={color} strokeWidth=".2" />
  </>
)
const HOOKS: Record<HookKind, ReactNode> = {
  fisso: (
    <>
      <path
        d="M0 -1.85L.28 -1.25L.9 -1.18L.44 -.75L.56 -.14L0 -.45L-.56 -.14L-.44 -.75L-.9 -1.18L-.28 -1.25Z"
        fill="#ff5a4e"
        stroke={INK}
        strokeWidth=".13"
      />
      {ring('#ffc531')}
    </>
  ),
  mobile: (
    <>
      <circle cy="-.95" r=".55" fill="#74ccff" stroke={INK} strokeWidth=".13" />
      <circle cy="-.95" r=".16" fill="#ffc531" />
      {ring('#74ccff')}
    </>
  ),
  breve: (
    <>
      <ellipse cy="-1.45" rx=".78" ry=".95" fill="#ffa6d5" stroke={INK} strokeWidth=".13" />
      <ellipse cx="-.3" cy="-1.75" rx=".13" ry=".26" fill="#ffffff" transform="rotate(18 -.3 -1.75)" />
      {ring('#ffa6d5')}
    </>
  ),
  elastico: (
    <>
      <path d="M-.3 -.45L.3 -.65L-.3 -.85L.3 -1.05L-.3 -1.25L.3 -1.45" fill="none" stroke={INK} strokeWidth=".34" strokeLinejoin="round" />
      <path
        d="M-.3 -.45L.3 -.65L-.3 -.85L.3 -1.05L-.3 -1.25L.3 -1.45"
        fill="none"
        stroke="#4be0b0"
        strokeWidth=".16"
        strokeLinejoin="round"
      />
      {ring('#4be0b0')}
    </>
  ),
}
const FIRE = Array.from({ length: 10 }, (_, i) => {
  const a = (i / 10) * Math.PI * 2
  return [Math.cos(a) * 0.72, Math.sin(a) * HOOP_R * 1.1, (a * 180) / Math.PI + 90] as const
})

type Props = {
  data: SwingData
  picture: Picture
  color: string
  shape: AvatarShape
  label: string
  /** Quanti metri si vedono in larghezza e in altezza, e dove sta chi vola (0 = bordo sinistro). */
  wide?: number
  high?: number
  lead?: number
  /** Quanto in basso si guarda: di solito un metro sotto la pista. */
  low?: number
  /** Quanto è grande chi vola. */
  big?: number
}
export function Side({ data, picture, color, shape, label, wide = 11, high = 16, lead = 0.36, low = -1, big = 1 }: Props) {
  const { x, y, lean, hook, tick, popped, down } = picture
  const left = x - wide * lead
  const look = lookAt(x)
  const top = -(high + low)
  const seen = (at: number, room = 2.5) => at > left - room && at < left + wide + room
  const held = hook === null ? null : data.hooks[hook]!
  const stripes = Array.from({ length: Math.ceil(wide / 4) + 2 }, (_, i) => (Math.floor(left / 4) + i) * 4)
  return (
    <svg
      viewBox={`${left.toFixed(2)} ${top} ${wide} ${high}`}
      width="100%"
      height="100%"
      preserveAspectRatio="xMidYMid slice"
      role="img"
      aria-label={label}
    >
      <rect x={left - wide} y={top - 20} width={wide * 3} height={60} fill={look.wall} />
      {stripes.map((at) => (
        <rect key={at} x={at} y={top - 20} width="2" height={60} fill={look.wall2} />
      ))}
      <rect x={left - wide} y="0" width={wide * 3} height="30" fill={look.floor} />
      <rect x={left - wide} y="-.5" width={wide * 3} height=".5" fill="#fff4e0" stroke={INK} strokeWidth=".1" />
      {seen(START.x) && (
        <g transform={`translate(0 ${-(START.y - 0.5)})`} stroke={INK} strokeWidth=".13">
          <rect x="-.4" y="0" width=".8" height="6" fill="#ff8270" />
          <rect x="-1.15" y="0" width="2.3" height=".4" rx=".15" fill="#fff4e0" />
        </g>
      )}
      {data.pads
        .filter((at) => seen(at))
        .map((at) => (
          <g key={at} transform={`translate(${at} 0)`} stroke={INK} strokeWidth=".13" strokeLinecap="round">
            <path d="M-1.4 -.7L-1.6 0M1.4 -.7L1.6 0M0 -.7V0" strokeWidth=".2" />
            <rect x={-PAD.half} y={-PAD.high} width={PAD.half * 2} height=".34" rx=".17" fill="#74a0ff" />
          </g>
        ))}
      {data.hooks.map((h, i) => {
        if (!seen(h[1], 4) || popped.includes(i)) return null
        const [hx, hy] = hookAt(h, tick)
        return (
          <g key={i} transform={`translate(${hx.toFixed(2)} ${(-hy).toFixed(2)})`}>
            {h[0] !== 'breve' && <path d="M0 -1.2V-30" stroke={INK} strokeWidth=".1" opacity=".7" />}
            {HOOKS[h[0]]}
          </g>
        )
      })}
      {data.hoops
        .filter(([at]) => seen(at))
        .map(([hx, hy]) => (
          <g key={hx} transform={`translate(${hx} ${-hy})`}>
            <ellipse rx=".66" ry={HOOP_R} fill="none" stroke={INK} strokeWidth=".44" />
            <ellipse rx=".66" ry={HOOP_R} fill="none" stroke="#ff5a4e" strokeWidth=".22" />
            {FIRE.map(([fx, fy, turn]) => (
              <path
                key={turn}
                d="M0 .12C-.3 .02 -.24 -.3 0 -.62C.24 -.3 .3 .02 0 .12Z"
                transform={`translate(${fx.toFixed(2)} ${fy.toFixed(2)}) rotate(${turn})`}
                fill="#ffc531"
                stroke="#ff6a2b"
                strokeWidth=".12"
              />
            ))}
          </g>
        ))}
      {held && (
        <line
          x1={x.toFixed(2)}
          y1={(-y).toFixed(2)}
          x2={hookAt(held, tick)[0].toFixed(2)}
          y2={(-hookAt(held, tick)[1] + 0.4).toFixed(2)}
          stroke={ROPE[held[0]]}
          strokeWidth=".14"
        />
      )}
      {/* Le figure degli avatar sono larghe 100. */}
      <g
        transform={`translate(${x.toFixed(2)} ${(-y).toFixed(2)}) rotate(${((-lean * 180) / Math.PI).toFixed(0)}) scale(${(down ? 0.0165 : 0.0145) * big} ${(down ? 0.0125 : 0.0145) * big}) translate(-50 -50)`}
      >
        <g fill={color} stroke={INK} strokeWidth="9" strokeLinejoin="round">
          {silhouetteOf(shape)}
        </g>
        <g fill={color}>{silhouetteOf(shape)}</g>
        {faceOf(shape)}
      </g>
    </svg>
  )
}
