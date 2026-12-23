import type { Prize } from '../../../../shared/fishing.ts'
import { INK } from './look.ts'

/* I premi disegnati in piano, per le regole, il riepilogo e il confronto. Centro nell'origine, larghi circa 2. */

const line = { stroke: INK, strokeWidth: 0.11, strokeLinejoin: 'round', strokeLinecap: 'round' } as const
const STAR = Array.from({ length: 10 }, (_, i) => {
  const r = i % 2 ? 0.45 : 0.92
  const a = (i * Math.PI) / 5 - Math.PI / 2
  return `${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`
}).join('L')

export function PrizeArt({ kind }: { kind: Prize }) {
  switch (kind) {
    case 'corona':
      return (
        <>
          <path d="M-.72 .55-.86-.4-.38 0 0-.68.38 0 .86-.4.72 .55z" fill="#ffc21a" {...line} />
          {[-0.86, 0, 0.86].map((x) => (
            <circle key={x} cx={x} cy={x ? -0.44 : -0.72} r={0.13} fill="#ff4d8d" {...line} strokeWidth={0.08} />
          ))}
        </>
      )
    case 'stella':
      return (
        <>
          <path d={`M${STAR}z`} fill="#ff7eb8" {...line} />
          <circle cx={-0.16} cy={-0.05} r={0.08} fill={INK} />
          <circle cx={0.16} cy={-0.05} r={0.08} fill={INK} />
        </>
      )
    case 'pesce':
      return (
        <>
          <path d="M-.5 0-.95-.42V.42z" fill="#ffd43b" {...line} />
          <ellipse cx={0.12} rx={0.76} ry={0.52} fill="#ff8a3d" {...line} />
          <circle cx={0.5} cy={-0.12} r={0.09} fill={INK} />
        </>
      )
    case 'papera':
      return (
        <>
          <path d="M-.9 0C-.8 .85 .62 .85 .62 .15 .62-.1 .1-.05-.1 0-.4 .1-.7 .1-.9 0z" fill="#ffdf3d" {...line} />
          <path d="M.62-.42 1-.3 .62-.14z" fill="#ff8a3d" {...line} />
          <circle cx={0.32} cy={-0.36} r={0.38} fill="#ffe566" {...line} />
          <circle cx={0.42} cy={-0.44} r={0.08} fill={INK} />
        </>
      )
    case 'stivale':
      return (
        <>
          <path d="M-.55-.8H.12V.08C.5 .1 .86 .2 .86 .6H-.55z" fill="#a98bb5" {...line} />
          <path d="M-.6 .72H.9" {...line} strokeWidth={0.2} />
          <path d="M-.55-.52H.12" {...line} />
        </>
      )
    case 'lattina':
      return (
        <>
          <path d="M-.52-.5-.2-.98 .5-.72" fill="#c4ccdb" {...line} />
          <rect x={-0.52} y={-0.5} width={1.04} height={1.3} rx={0.12} fill="#8d97ad" {...line} />
          <rect x={-0.52} y={-0.16} width={1.04} height={0.6} fill="#7fbf8e" {...line} />
        </>
      )
  }
}

export const PrizeIcon = ({ kind, size = 28 }: { kind: Prize; size?: number }) => (
  <svg viewBox="-1.1 -1.1 2.2 2.2" width={size} height={size} aria-hidden="true">
    <PrizeArt kind={kind} />
  </svg>
)

/** Il magnete con le punte a y = 0. */
export const MagnetArt = () => (
  <>
    <path d="M-.62 0V-.75A.62 .62 0 0 1 .62-.75V0H.24V-.75A.24 .24 0 0 0-.24-.75V0z" fill="#e5344d" {...line} />
    <path d="M-.62 0V-.32H-.24V0zM.62 0V-.32H.24V0z" fill="#ffffff" {...line} />
  </>
)
