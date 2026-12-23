import type { ReactNode } from 'react'
import { boxOf, JAM, LANES, LENGTH, SIZES, WIDTH, type Car, type World } from '../../../../shared/traffic.ts'
import { coatOf, INK, LAWN, PAVING, ROAD } from './look.ts'

/*
 * L'incrocio visto dritto dall'alto, disegnato in piano: per lo schemino delle regole, il riepilogo e il confronto,
 * dove una scena 3D peserebbe troppo. Un'unità è un quadretto e le y crescono verso il basso.
 */

const line = { stroke: INK, strokeWidth: 0.09, strokeLinejoin: 'round' } as const

/** Il veicolo visto da sopra, con il muso verso destra e il centro nell'origine. */
function Top({ kind, n }: Pick<Car, 'kind' | 'n'>) {
  const coat = coatOf(n, kind)
  const [w, h] = [SIZES[kind].long / 1000, SIZES[kind].wide / 1000]
  const face = (x: number, r = 0.24, color = '#fff4e0') => (
    <>
      <circle cx={x} cy={0} r={r} fill={color} {...line} strokeWidth={0.07} />
      <circle cx={x + r * 0.55} cy={-r * 0.42} r={0.05} fill={INK} />
      <circle cx={x + r * 0.55} cy={r * 0.42} r={0.05} fill={INK} />
    </>
  )
  if (kind === 'persona') return face(0, 0.27, coat)
  if (kind === 'bici')
    return (
      <>
        <path d={`M${-w / 2} 0H${w / 2}`} stroke={INK} strokeWidth={0.2} strokeLinecap="round" />
        <path d="M.34 -.24V.24" stroke={INK} strokeWidth={0.1} strokeLinecap="round" />
        {face(-0.05, 0.25, coat)}
      </>
    )
  if (kind === 'trenino')
    return (
      <>
        <path d={`M${-w / 2 + 0.3} 0H1`} stroke={INK} strokeWidth={0.14} />
        <rect x={0.72} y={-h / 2} width={w / 2 - 0.72} height={h} rx={0.32} fill={coat} {...line} />
        <circle cx={1.78} cy={0} r={0.15} fill={INK} />
        {['#ffd43b', '#4be0b0'].map((color, i) => (
          <g key={color} transform={`translate(${-0.12 - i * 1.4} 0)`}>
            <rect x={-0.6} y={-h / 2} width={1.2} height={h} rx={0.16} fill={color} {...line} />
            {face(0, 0.24, i ? '#ffa6d5' : '#74ccff')}
          </g>
        ))}
      </>
    )
  return (
    <>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={kind === 'kart' ? 0.42 : 0.24} fill={coat} {...line} />
      {kind === 'furgone' ? (
        <>
          <path d={[-0.75, -0.35, 0.05].map((x) => `M${x} ${-h / 2 + 0.05}v${h - 0.1}`).join('')} stroke="#ff8fb8" strokeWidth={0.2} />
          <rect x={0.42} y={-0.4} width={0.26} height={0.8} rx={0.08} fill="#74ccff" />
        </>
      ) : (
        <>
          <rect x={0.26} y={-0.3} width={0.14} height={0.6} rx={0.06} fill="#ffffff" />
          {face(-0.12)}
        </>
      )}
    </>
  )
}

/** Il veicolo da solo, per le liste. */
export const VehicleIcon = ({ kind, n = 1, size = 40 }: Pick<Car, 'kind'> & { n?: number; size?: number }) => {
  const w = SIZES[kind].long / 1000 + 0.3
  return (
    <svg viewBox={`${-w / 2} -0.7 ${w} 1.4`} width={(size * w) / 1.4} height={size} aria-hidden="true">
      <Top kind={kind} n={n} />
    </svg>
  )
}

type Drawn = Pick<Car, 'n' | 'kind' | 'lane' | 'pos'> & { held?: boolean }
type Props = {
  cars: readonly Drawn[]
  /** Quanti aspettano fuori da ogni corsia. */
  outside?: readonly number[]
  over?: World['over']
  /** Il pezzo da mostrare, in quadretti: x, y, larghezza, altezza. */
  view?: readonly [number, number, number, number]
  label: string
  children?: ReactNode
}

const [W, L] = [WIDTH / 1000, LENGTH / 1000]
const STREET = -(LANES[2]!.at + LANES[3]!.at) / 2000
const TRACK = -LANES[4]!.at / 1000

export function Plan({ cars, outside = [], over = null, view = [-W / 2, -L / 2, W, L], label, children }: Props) {
  const at = (car: Drawn) => {
    const { x0, x1, y0, y1 } = boxOf(car)
    return { x: (x0 + x1) / 2000, y: -(y0 + y1) / 2000 }
  }
  const turn = (lane: number) => {
    const { axis, dir } = LANES[lane]!
    return axis === 'x' ? (dir > 0 ? 0 : 180) : dir > 0 ? -90 : 90
  }
  const hit = over?.why === 'scontro' ? cars.filter((c) => c.n === over.a || c.n === over.b).map(boxOf) : []
  const bang = hit.length === 2 && {
    x: (Math.max(hit[0]!.x0, hit[1]!.x0) + Math.min(hit[0]!.x1, hit[1]!.x1)) / 2000,
    y: -(Math.max(hit[0]!.y0, hit[1]!.y0) + Math.min(hit[0]!.y1, hit[1]!.y1)) / 2000,
  }
  return (
    <svg viewBox={view.join(' ')} preserveAspectRatio="xMidYMid slice" role="img" aria-label={label}>
      <rect x={-W} y={-L} width={W * 2} height={L * 2} fill={LAWN} />
      <path d={`M0 ${-L}V${L}`} stroke={PAVING} strokeWidth={3.7} />
      <path d={`M${-W} ${STREET}H${W}`} stroke={PAVING} strokeWidth={3.6} />
      <path d={`M${-W} 0H${W}`} stroke={PAVING} strokeWidth={1.9} />
      <path d={`M0 ${-L}V${L}`} stroke={ROAD} strokeWidth={3} />
      <path d={`M${-W} ${STREET}H${W}`} stroke={ROAD} strokeWidth={2.9} />
      <path d="M-1.2 0H1.3" stroke="#ffffff" strokeWidth={1.3} strokeDasharray="0.28 0.2" />
      <path d={`M${-W} ${TRACK}H${W}`} stroke="#a5683a" strokeWidth={1.1} strokeDasharray="0.22 0.38" />
      <path d={`M${-W} ${TRACK - 0.34}H${W}M${-W} ${TRACK + 0.34}H${W}`} stroke="#dfe6f2" strokeWidth={0.1} />
      {cars.map((car) => {
        const { x, y } = at(car)
        return (
          <g key={car.n} transform={`translate(${x} ${y}) rotate(${turn(car.lane)})`}>
            <Top kind={car.kind} n={car.n} />
          </g>
        )
      })}
      {cars
        .filter((c) => c.held)
        .map((car) => {
          const { x, y } = at(car)
          return (
            <g key={car.n} transform={`translate(${x} ${y})`}>
              <circle r={0.46} fill="#e5344d" stroke="#ffffff" strokeWidth={0.12} />
              <path d="M-.24 0H.24" stroke="#ffffff" strokeWidth={0.16} strokeLinecap="round" />
            </g>
          )
        })}
      {outside.map((count, lane) => {
        const { axis, at: side, dir } = LANES[lane]!
        const edge = -dir * ((axis === 'x' ? W : L) / 2 - 0.5)
        return (
          count >= JAM - 1 && (
            <g key={lane} transform={axis === 'x' ? `translate(${edge} ${-side / 1000})` : `translate(${side / 1000} ${-edge})`}>
              <circle r={0.62} fill="#e5344d" {...line} />
              <text y={0.26} textAnchor="middle" fontSize={0.74} fontWeight={900} fill="#ffffff">
                +{count}
              </text>
            </g>
          )
        )
      })}
      {bang && (
        <path
          transform={`translate(${bang.x} ${bang.y}) scale(0.72)`}
          d="M0-1.25.3-.5 1-.85.65-.2 1.35.15.6.35.75 1.1.15.65-.35 1.2-.4.5-1.2.55-.65.1-1.25-.45-.5-.4z"
          fill="#ffd43b"
          {...line}
          strokeWidth={0.12}
        />
      )}
      {children}
    </svg>
  )
}
