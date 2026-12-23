import { useLayoutEffect, useRef, useState } from 'react'
import { HITS } from '../../../../shared/popcorn.ts'
import { INK } from './Gauge.tsx'
import css from './Kettle.module.css'

/** Un chicco scoppiato: tre pallette bianche e una giallina. */
export const Corn = ({
  x = 0,
  y = 0,
  size = 1,
  turn = 0,
  burnt = false,
}: {
  x?: number
  y?: number
  size?: number
  turn?: number
  burnt?: boolean
}) => (
  <g transform={`translate(${x} ${y}) rotate(${turn}) scale(${size})`}>
    <path
      d="M -8 2 A 6 6 0 0 1 -5 -7 A 6.5 6.5 0 0 1 6 -7 A 6 6 0 0 1 8 3 A 6 6 0 0 1 0 8 A 6 6 0 0 1 -8 2 Z"
      fill={burnt ? '#6b5560' : '#fffaf0'}
      stroke={INK}
      strokeWidth={2.6}
      strokeLinejoin="round"
    />
    <circle cx={0} cy={0} r={3} fill={burnt ? '#3d2e3f' : '#ffc94d'} />
  </g>
)

/** Il mucchio dentro al secchiello: file sempre più strette, dal basso in alto. */
const HEAP = [
  [-27, 0, 8],
  [-9, 2, 60],
  [9, 0, 120],
  [27, 2, 30],
  [-20, -11, 200],
  [0, -13, 80],
  [19, -11, 150],
  [-10, -23, 20],
  [10, -23, 260],
  [0, -33, 100],
] as const
/** Dove volano i popcorn appena scoppiati: [x, altezza, giro, ritardo]. */
const JUMPS = [
  [-88, -34, 200, 0],
  [-60, -56, -160, 40],
  [-32, -44, 240, 90],
  [30, -52, -220, 20],
  [62, -58, 180, 70],
  [90, -36, -200, 50],
  [-112, -18, 150, 110],
  [112, -20, -150, 130],
] as const

type Props = {
  /** Quanti colpi buoni ci sono nel secchiello. */
  hits: number
  /** Quanti popcorn sono usciti con l'ultimo colpo: ne salta di più quando è al centro. */
  burst: { key: number; popcorn: number } | null
  burnt?: boolean
}

/** Il pentolino appeso in cima alla teca: quando si fa centro si inclina e scoppietta. */
const Pot = ({ burst, burnt }: { burst: Props['burst']; burnt: boolean }) => (
  <g key={burst?.key} className={burst ? css.tilt : undefined}>
    <path d="M -46 0 L -46 -26 M 46 0 L 46 -26" stroke={INK} strokeWidth={8} strokeLinecap="round" />
    <path d="M -56 -27 L 56 -27" stroke={INK} strokeWidth={13} strokeLinecap="round" />
    <path d="M -56 -27 L 56 -27" stroke="#ffc94d" strokeWidth={6} strokeLinecap="round" />
    {[-26, -9, 9, 26].map((x, i) => (
      <Corn key={x} x={x} y={i % 2 ? -7 : -3} size={0.95} turn={i * 80} burnt={burnt} />
    ))}
    <path
      d="M -46 -2 L 46 -2 L 40 24 Q 37 32 28 32 L -28 32 Q -37 32 -40 24 Z"
      fill="#8fa3dd"
      stroke={INK}
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <path d="M -33 9 L -29 21" stroke="#eaf3ff" strokeWidth={6} strokeLinecap="round" />
    <path d="M -50 -2 L 50 -2" stroke={INK} strokeWidth={10} strokeLinecap="round" />
    <path d="M -50 -2 L 50 -2" stroke="#eaf3ff" strokeWidth={4} strokeLinecap="round" />
  </g>
)

/** Quanto è alta la teca, in unità del disegno (300 di larghezza): si prende tutto lo spazio che c'è. */
function useHeight() {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(LOW)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setHeight(Math.max(LOW, Math.round((300 * box.clientHeight) / (box.clientWidth || 1))))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, height }
}
/** La teca più bassa possibile, e da che altezza ci sta anche il pentolino. */
const LOW = 104
const ROOMY = 168
/** Dove poggia il secchiello, e il fondo del disegno. */
const [STAND, BOTTOM] = [29, 38]

/** La teca della macchina, con il secchiello che si riempie e i popcorn che saltano. */
export function Kettle({ hits, burst, burnt = false }: Props) {
  const { ref, height } = useHeight()
  const heap = Math.round((HEAP.length * hits) / HITS)
  const top = BOTTOM - height
  const roomy = height >= ROOMY
  // Con il pentolino, il secchiello prende i due terzi di quello che resta.
  const size = Math.max(1, Math.min(1.75, (height - (roomy ? 84 : 14)) / 84))
  const pot = top + 44
  return (
    <div ref={ref} className={css.box}>
      <svg viewBox={`-150 ${top} 300 ${height}`} className={css.kettle} aria-hidden="true">
        <rect
          x={-147}
          y={top + 3}
          width={294}
          height={height - 6}
          rx={16}
          fill={burnt ? '#6d5a86' : '#ffe9a8'}
          stroke={INK}
          strokeWidth={6}
        />
        {roomy && <path d={`M -144 ${top + 24} L 144 ${top + 24}`} stroke={burnt ? '#594873' : '#ffdc7d'} strokeWidth={36} />}
        <path
          d="M -147 14 L 147 14 L 147 19 A 16 16 0 0 1 131 35 L -131 35 A 16 16 0 0 1 -147 19 Z"
          fill="#ffc94d"
          stroke={INK}
          strokeWidth={6}
        />
        {/* I popcorn già sul fondo della teca. */}
        {[-128, -109, -92, 92, 110, 129].map((x, i) => (
          <Corn key={x} x={x} y={10 - (i % 2) * 2} size={0.95} turn={i * 70} burnt={burnt} />
        ))}
        <path
          d={`M -132 ${top + 20} L -132 ${top + 20 + height * 0.3} M -120 ${top + 20} L -120 ${top + 20 + height * 0.13}`}
          stroke="#ffffff"
          strokeWidth={6}
          strokeLinecap="round"
          opacity={0.8}
        />
        {roomy && (
          <g transform={`translate(0 ${pot})`}>
            <path d="M 0 -30 L 0 -41" stroke={INK} strokeWidth={9} />
            <Pot burst={burst} burnt={burnt} />
          </g>
        )}
        <g transform={`translate(0 ${STAND}) scale(${size}) translate(0 ${-STAND})`}>
          <g className={burst ? css.bump : undefined} key={`secchiello${burst?.key ?? ''}`}>
            {HEAP.slice(0, heap).map(([x, y, turn]) => (
              <Corn key={`${x},${y}`} x={x} y={y - 16} size={1.15} turn={turn} burnt={burnt} />
            ))}
            <path d="M -40 -15 L 40 -15 L 31 29 L -31 29 Z" fill="#ffffff" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
            {[-24, 0, 24].map((x) => (
              <path key={x} d={`M ${x - 6} -13 L ${x + 6} -13 L ${x * 0.78 + 4.6} 27 L ${x * 0.78 - 4.6} 27 Z`} fill="#e8434f" />
            ))}
            <path d="M -44 -15 L 44 -15" stroke={INK} strokeWidth={11} strokeLinecap="round" />
            <path d="M -44 -15 L 44 -15" stroke="#ffd43b" strokeWidth={5} strokeLinecap="round" />
          </g>
          {burnt && (
            <g className={css.smoke} fill="#c9c2dd" stroke={INK} strokeWidth={3}>
              <circle cx={-10} cy={-44} r={13} />
              <circle cx={13} cy={-52} r={10} />
              <circle cx={26} cy={-38} r={7} />
            </g>
          )}
        </g>
        {burst &&
          JUMPS.slice(0, Math.max(3, Math.round(burst.popcorn / 4))).map(([x, y, turn, delay]) => (
            <g
              key={`${burst.key},${x}`}
              className={css.jump}
              style={
                {
                  '--x': `${x}px`,
                  '--from': `${roomy ? pot - 10 : -18}px`,
                  '--y': `${roomy ? pot - 24 - y * 0.2 : y}px`,
                  '--turn': `${turn}deg`,
                  animationDelay: `${delay}ms`,
                } as React.CSSProperties
              }
            >
              <Corn size={roomy ? 1.4 : 1.2} />
            </g>
          ))}
      </svg>
    </div>
  )
}
