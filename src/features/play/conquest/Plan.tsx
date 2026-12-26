import { memo, type ReactNode } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import { CELL, COLS, FOE_R, LAND, LONG, ROWS, VOID, WIDE, type FoeKind, type Spot } from '../../../../shared/conquest.ts'
import { faceOf, silhouetteOf } from '../../../components/Avatar.tsx'
import { INK, lookOf } from './look.ts'

/*
 * L'arena disegnata in piano, per i riquadri piccoli: le regole, la fine della partita, il confronto.
 * Il gioco è in 3D (ArenaScene). Un'unità è un metro.
 */

export type PlanFoe = { kind: FoeKind; x: number; y: number; vx: number; vy: number }
export type Picture = {
  arena: number
  cells: Uint8Array
  hero: Spot
  /** La scia, dalla casa a chi gioca; broken: un nemico l'ha appena toccata lì. */
  path: Spot[]
  broken?: Spot | null
  foes: PlanFoe[]
  coins: Spot[]
  stars: [x: number, y: number, times: number][]
}

/** Tutti i quadretti di un tipo, riga per riga, in un disegno solo. */
function tiles(cells: Uint8Array, is: (cell: number) => boolean) {
  let d = ''
  for (let r = 0; r < ROWS; r++)
    for (let c = 0; c < COLS; c++) {
      if (!is(cells[r * COLS + c]!)) continue
      const from = c
      while (c + 1 < COLS && is(cells[r * COLS + c + 1]!)) c++
      d += `M${from * CELL} ${r * CELL}h${(c + 1 - from) * CELL}v${CELL}h${(from - c - 1) * CELL}z`
    }
  return d
}
const star = (outer: number, inner: number) =>
  Array.from({ length: 10 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2
    const r = i % 2 ? inner : outer
    return `${(Math.cos(a) * r).toFixed(3)},${(Math.sin(a) * r).toFixed(3)}`
  }).join(' ')
const [BIG_STAR, SMALL_STAR] = [star(0.78, 0.48), star(0.24, 0.11)]

const Ground = memo(function Ground({ cells, arena, color }: { cells: Uint8Array; arena: number; color: string }) {
  const look = lookOf(arena)
  const floor = tiles(cells, (c) => c !== VOID)
  const land = tiles(cells, (c) => c === LAND)
  return (
    <>
      <path d={floor} transform="translate(0 .5)" fill={look.side} stroke={look.side} strokeWidth=".3" strokeLinejoin="round" />
      <path d={floor} fill={look.tile} stroke={look.tile} strokeWidth=".3" strokeLinejoin="round" />
      <path d={land} transform="translate(0 .16)" fill={INK} stroke={INK} strokeWidth=".36" strokeLinejoin="round" opacity=".45" />
      <path d={land} transform="translate(0 -.1)" fill={color} stroke={color} strokeWidth=".3" strokeLinejoin="round" />
    </>
  )
})

const FOES: Record<FoeKind, ReactNode> = {
  pallina: (
    <>
      <circle r=".48" fill="#ff5a4e" stroke={INK} strokeWidth=".1" />
      <path d="M-.1 -.44Q.06 0 -.1 .44" fill="none" stroke="#fff4e0" strokeWidth=".14" />
      {[-0.17, 0.17].map((y) => (
        <circle key={y} cx=".22" cy={y} r=".1" fill="#ffffff" stroke={INK} strokeWidth=".08" />
      ))}
    </>
  ),
  ape: (
    <>
      {[-1, 1].map((s) => (
        <ellipse
          key={s}
          cx="-.05"
          cy={s * 0.42}
          rx=".18"
          ry=".28"
          fill="#cfeeff"
          stroke={INK}
          strokeWidth=".07"
          transform={`rotate(${s * 18})`}
        />
      ))}
      <ellipse rx=".5" ry=".34" fill="#ffd43b" stroke={INK} strokeWidth=".1" />
      <path d="M-.2 -.28V.28M.04 -.31V.31" stroke={INK} strokeWidth=".12" />
    </>
  ),
  auto: (
    <>
      <ellipse rx=".62" ry=".48" fill={INK} />
      <ellipse rx=".47" ry=".34" fill="#7a5cf0" />
      <circle cx="-.1" r=".17" fill="#fff4e0" stroke={INK} strokeWidth=".07" />
      {[-0.19, 0.19].map((y) => (
        <circle key={y} cx=".32" cy={y} r=".09" fill="#ffffff" />
      ))}
    </>
  ),
}

type Props = {
  picture: Picture
  color: string
  shape: AvatarShape
  label: string
  /** Il pezzo di pista da far vedere; senza, tutta. */
  view?: [x: number, y: number, w: number, h: number]
}
export function Plan({ picture, color, shape, label, view = [-0.5, -0.6, WIDE + 1, LONG + 1.6] }: Props) {
  const { arena, cells, hero, path, broken, foes, coins, stars } = picture
  const line = path.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  return (
    <svg viewBox={view.join(' ')} width="100%" height="100%" preserveAspectRatio="xMidYMid meet" role="img" aria-label={label}>
      <Ground cells={cells} arena={arena} color={color} />
      {path.length > 1 && (
        <g fill="none" strokeLinecap="round" strokeLinejoin="round">
          <polyline points={line} stroke={INK} strokeWidth=".72" opacity=".35" />
          <polyline points={line} stroke={broken ? '#ff3b4e' : color} strokeWidth=".52" />
        </g>
      )}
      {coins.map(([x, y]) => (
        <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
          <circle r=".36" fill="#ffd43b" stroke={INK} strokeWidth=".08" />
          <polygon points={SMALL_STAR} fill="#e89a00" />
        </g>
      ))}
      {stars.map(([x, y, times]) => (
        <g key={`${x} ${y}`} transform={`translate(${x} ${y})`}>
          <polygon points={BIG_STAR} fill={times === 3 ? '#ff5fa8' : '#ff9a3d'} stroke={INK} strokeWidth=".1" strokeLinejoin="round" />
          <text textAnchor="middle" y=".22" fontSize=".6" fontWeight="900" fill={INK}>
            ×{times}
          </text>
        </g>
      ))}
      {foes.map(({ kind, x, y, vx, vy }, i) => (
        <g key={i} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${(FOE_R[kind] / 0.45) * 1.15})`}>
          <g transform={`rotate(${((Math.atan2(vy, vx) * 180) / Math.PI).toFixed(0)})`}>{FOES[kind]}</g>
        </g>
      ))}
      {/* Le figure degli avatar sono larghe 100. */}
      <g transform={`translate(${hero[0].toFixed(2)} ${hero[1].toFixed(2)}) scale(.0175) translate(-50 -56)`}>
        <g fill={color} stroke={INK} strokeWidth="7" strokeLinejoin="round">
          {silhouetteOf(shape)}
        </g>
        {faceOf(shape)}
      </g>
      {broken && (
        <polygon
          points={star(1.25, 0.62)}
          transform={`translate(${broken[0].toFixed(2)} ${broken[1].toFixed(2)}) rotate(12)`}
          fill="#ffd43b"
          stroke={INK}
          strokeWidth=".12"
          strokeLinejoin="round"
          opacity=".92"
        />
      )}
    </svg>
  )
}
