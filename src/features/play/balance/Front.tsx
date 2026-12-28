import type { AvatarShape } from '../../../../shared/avatar.ts'
import type { LoadKind } from '../../../../shared/balance.ts'
import { faceOf, silhouetteOf } from '../../../components/Avatar.tsx'
import type { Look } from './look.ts'

/*
 * L'equilibrista disegnato di fronte, per i riquadri piccoli: le regole, la fine, il confronto. Il gioco è in 3D (RopeScene).
 * I piedi sono in (0, 0) e un'unità è un metro; l'altezza va verso il basso.
 */

export type Picture = {
  lean: number
  /** Da che parte spinge il vento: 0 se non c'è. */
  wind: -1 | 0 | 1
  loads: { side: -1 | 1; kind: LoadKind }[]
  look: Look
  /** Caduto nella rete. */
  down: boolean
}

const INK = '#1d1445'
const THINGS: Record<LoadKind, React.ReactNode> = {
  uccellino: (
    <g stroke={INK} strokeWidth=".06">
      <ellipse cy="-.32" rx=".34" ry=".32" fill="#74ccff" />
      <path d="M-.1 -.36L0 -.2L.1 -.36Z" fill="#ff8a3d" strokeLinejoin="round" />
      <circle cx="-.14" cy="-.44" r=".035" fill={INK} />
      <circle cx=".14" cy="-.44" r=".035" fill={INK} />
    </g>
  ),
  gattino: (
    <g stroke={INK} strokeWidth=".06" strokeLinejoin="round">
      <path d="M-.32 -.4L-.3 -.82L-.08 -.66H.08L.3 -.82L.32 -.4C.34 -.1 .2 0 0 0S-.34 -.1 -.32 -.4Z" fill="#ff8a3d" />
      <circle cx="-.13" cy="-.4" r=".035" fill={INK} />
      <circle cx=".13" cy="-.4" r=".035" fill={INK} />
      <path d="M-.07 -.27Q0 -.2 .07 -.27" fill="none" strokeLinecap="round" />
    </g>
  ),
  palloncini: (
    <g stroke={INK} strokeWidth=".06">
      <path d="M0 0L-.28 -.7M0 0L.28 -.75M0 0V-1.1" fill="none" />
      <ellipse cx="-.3" cy="-.95" rx=".26" ry=".32" fill="#ffa6d5" />
      <ellipse cx=".3" cy="-1" rx=".26" ry=".32" fill="#ffc531" />
      <ellipse cy="-1.4" rx=".26" ry=".32" fill="#4be0b0" />
    </g>
  ),
}
/** Un tendone in lontananza. */
const tent = (x: number, s: number, color: string) => (
  <g transform={`translate(${x} 2.1) scale(${s})`}>
    <path d="M-1 0V-.7L0 -1.9L1 -.7V0Z" fill={color} />
    <path d="M-.36 0V-.7L0 -1.9L.36 -.7V0Z" fill="#fff4e0" />
    <path d="M0 -1.9V-2.3L.4 -2.15L0 -2" fill="#ffc531" stroke="#ffffff" strokeWidth=".06" />
  </g>
)

type Props = { picture: Picture; color: string; shape: AvatarShape; label: string }
export function Front({ picture: { lean, wind, loads, look, down }, color, shape, label }: Props) {
  const turn = (lean * 180) / Math.PI
  const tilt = loads.reduce((sum, { side, kind }) => sum + (kind === 'palloncini' ? -7 : 7) * side, 0)
  return (
    <svg viewBox="-2.7 -3.3 5.4 5.4" width="100%" height="100%" preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
      <rect x="-20" y="-20" width="40" height="40" fill={look.sky} />
      <ellipse cx="0" cy="3.1" rx="12" ry="1.9" fill={look.grass} />
      {tent(-1.9, 0.75, '#ff5a4e')}
      {tent(1.8, 0.95, '#4aa9e8')}
      {down ? (
        <g stroke={INK} strokeWidth=".08">
          <path d="M-1.7 .9L-2 2.6M1.7 .9L2 2.6" strokeWidth=".14" />
          <ellipse cy=".9" rx="1.9" ry=".5" fill="#ff5a4e" />
          <ellipse cy=".9" rx="1.6" ry=".36" fill="#4a7df0" />
        </g>
      ) : (
        <path d="M-.06 0L-.3 6H.3L.06 0Z" fill="#ffe08a" stroke={INK} strokeWidth=".06" />
      )}
      {wind !== 0 && (
        <path
          d="M-2.4 -2.5H-.9M-1.6 -1.9H-.5M.9 -2.2H2.3M1 .4H2.2M-2.3 .2H-1.2"
          stroke="#ffffff"
          strokeWidth=".09"
          strokeLinecap="round"
          transform={wind < 0 ? 'scale(-1 1)' : undefined}
        />
      )}
      <g transform={down ? `translate(0 .7) rotate(${lean > 0 ? 80 : -80}) translate(0 .55)` : `rotate(${turn.toFixed(1)})`}>
        <path d="M-.16 -.5L-.03 -.04M.16 -.5L.03 -.04" stroke={INK} strokeWidth=".12" strokeLinecap="round" />
        {/* Le figure degli avatar sono larghe 100. */}
        <g transform="translate(0 -1.05) scale(.0124) translate(-50 -50)">
          <g fill={color} stroke={INK} strokeWidth="10" strokeLinejoin="round">
            {silhouetteOf(shape)}
          </g>
          <g fill={color}>{silhouetteOf(shape)}</g>
          {faceOf(shape)}
        </g>
        {!down && (
          <g transform={`translate(0 -.72) rotate(${tilt})`}>
            <path d="M-1.95 .22Q0 -.2 1.95 .22" fill="none" stroke={INK} strokeWidth=".24" strokeLinecap="round" />
            <path d="M-1.95 .22Q0 -.2 1.95 .22" fill="none" stroke="#fff4e0" strokeWidth=".12" strokeLinecap="round" />
            <path d="M-1.95 .22Q0 -.2 1.95 .22" fill="none" stroke="#ff5a4e" strokeWidth=".12" strokeDasharray=".3 .3" />
            {[-1, 1].map((s) => (
              <g key={s} stroke={INK} strokeWidth=".06">
                <circle cx={s * 1.97} cy=".23" r=".14" fill="#ffc531" />
                <circle cx={s * 0.46} cy=".02" r=".14" fill={color} />
              </g>
            ))}
            {loads.map(({ side, kind }) => (
              <g key={kind} transform={`translate(${side * 1.9} .12)`}>
                {THINGS[kind]}
              </g>
            ))}
          </g>
        )}
      </g>
    </svg>
  )
}
