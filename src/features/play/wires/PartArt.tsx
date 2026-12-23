import type { ReactNode } from 'react'
import type { Part } from '../../../../shared/wires.ts'
import { INK } from './look.ts'
import css from './Panel.module.css'

const line = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: 'round', strokeLinecap: 'round' } as const

/** I pezzi, disegnati in un quadrato da -20 a 20. Chi ha qualcosa che si muove, da acceso si muove. */
const ART: Record<Part, ReactNode> = {
  lampadina: (
    <>
      <path d="M -6 7 C -6 3 -12 1 -12 -6 A 12 12 0 0 1 12 -6 C 12 1 6 3 6 7 Z" fill="#ffe680" {...line} />
      <path d="M -4 5 L -4 -3 L 0 1 L 4 -3 L 4 5" fill="none" {...line} strokeWidth={1.8} />
      <rect x={-6} y={7} width={12} height={9} rx={2.5} fill="#b9b3d9" {...line} />
      <path d="M -6 11.5 L 6 11.5" {...line} strokeWidth={1.8} />
    </>
  ),
  ventola: (
    <>
      <circle r={17} fill="#d9f0ff" {...line} />
      <g className={css.spin}>
        {[0, 90, 180, 270].map((a) => (
          <path
            key={a}
            d="M 0 0 C 3 -5 11 -7 11 -13 C 5 -16 -2 -11 0 0 Z"
            transform={`rotate(${a})`}
            fill="#4db5ff"
            {...line}
            strokeWidth={2}
          />
        ))}
      </g>
      <circle r={3.4} fill="#ffd43b" {...line} strokeWidth={2} />
    </>
  ),
  campana: (
    <g className={css.swing}>
      <circle cy={12} r={4} fill="#ff8270" {...line} />
      <path d="M -14 10 C -9 6 -10 -1 -9 -5 A 9 9 0 0 1 9 -5 C 10 -1 9 6 14 10 Z" fill="#ffd43b" {...line} />
      <path d="M 0 -14 L 0 -17" {...line} strokeWidth={4} />
    </g>
  ),
  tromba: (
    <>
      <path d="M -16 -4 L -8 -4 L 8 -13 L 8 13 L -8 4 L -16 4 Z" fill="#ff8270" {...line} />
      <ellipse cx={8} cy={0} rx={4.5} ry={13} fill="#ffd1c9" {...line} />
      <g className={css.blink}>
        <path d="M 15 -6 Q 18 0 15 6" fill="none" {...line} stroke="#ffd43b" strokeWidth={3} />
      </g>
    </>
  ),
  stella: (
    <g className={css.beat}>
      <path d="M 0 -17 L 5 -6 L 17 -5 L 8 3 L 11 15 L 0 8.5 L -11 15 L -8 3 L -17 -5 L -5 -6 Z" fill="#ffd43b" {...line} />
      <circle r={3} cy={-1} fill="#ffffff" />
    </g>
  ),
  sveglia: (
    <g className={css.shake}>
      <path d="M -10 11 L -14 16 M 10 11 L 14 16" {...line} strokeWidth={3.4} />
      <circle cx={-9} cy={-12} r={5} fill="#ff8270" {...line} />
      <circle cx={9} cy={-12} r={5} fill="#ff8270" {...line} />
      <circle r={13} cy={1} fill="#ffffff" {...line} />
      <path d="M 0 -6 L 0 1 L 5 4" fill="none" {...line} />
    </g>
  ),
  radio: (
    <>
      <path d="M 6 -9 L 13 -18" {...line} />
      <rect x={-17} y={-9} width={34} height={24} rx={5} fill="#5fd0b4" {...line} />
      <circle cx={-6} cy={3} r={7} fill="#1f7f6b" {...line} strokeWidth={2} />
      <circle cx={-6} cy={3} r={2.4} fill="#c9f5ea" className={css.beat} />
      <path d="M 5 -2 L 13 -2 M 5 3 L 13 3" {...line} strokeWidth={2} />
      <circle cx={9} cy={9.5} r={2.4} fill="#ffd43b" {...line} strokeWidth={1.8} />
    </>
  ),
  robot: (
    <>
      <path d="M 0 -11 L 0 -16" {...line} />
      <circle cy={-16.5} r={2.6} fill="#ff5a52" {...line} strokeWidth={1.8} className={css.blink} />
      <path d="M -17 0 L -17 6 M 17 0 L 17 6" {...line} strokeWidth={4} />
      <rect x={-14} y={-11} width={28} height={26} rx={6} fill="#c9c2ee" {...line} />
      <circle cx={-6} cy={-1} r={3.6} fill="#4db5ff" {...line} strokeWidth={2} />
      <circle cx={6} cy={-1} r={3.6} fill="#4db5ff" {...line} strokeWidth={2} />
      <path d="M -6 8.5 L 6 8.5" {...line} />
    </>
  ),
}

/** Un pezzo della macchina nella sua finestrella: acceso si muove, spento è grigio e fermo. */
export function PartArt({
  part,
  x,
  y,
  size,
  target,
  on,
}: {
  part: Part
  x: number
  y: number
  size: number
  target: boolean
  on: boolean
}) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={target && on ? css.wanted : undefined}>
        <rect
          x={-size / 2}
          y={-size / 2}
          width={size}
          height={size}
          rx={size * 0.24}
          fill={target ? '#fff0a8' : '#5a4bc4'}
          stroke={target ? '#ff8270' : INK}
          strokeWidth={target ? 4 : 2.5}
        />
        <g transform={`scale(${(size * 0.82) / 40})`} className={on ? undefined : css.off}>
          {ART[part]}
        </g>
      </g>
    </g>
  )
}

/** Un pezzo da solo, per il cartello. */
export const PartIcon = ({ part, size = 30 }: { part: Part; size?: number }) => (
  <svg width={size} height={size} viewBox="-20 -20 40 40" aria-hidden="true">
    {ART[part]}
  </svg>
)
