import { useLayoutEffect, useRef, useState, type ReactNode, type Ref } from 'react'
import { INK } from './LockArt.tsx'
import css from './Chest.module.css'

/** Il disegno è largo 360 e alto quanto lo spazio che c'è; la serratura sta in mezzo alla cassa. */
const WIDTH = 360
/** Ogni scrigno ha i suoi colori: il legno, la sua ombra e il coperchio. */
const WOODS = [
  { wood: '#c9773f', dark: '#a85d2c', lid: '#dc8a4e' },
  { wood: '#3fa392', dark: '#2d8273', lid: '#55bba9' },
  { wood: '#d0588f', dark: '#ad3f73', lid: '#e274a6' },
  { wood: '#5a8fd8', dark: '#4272b8', lid: '#74a6ea' },
  { wood: '#8b62c9', dark: '#6d48a8', lid: '#a27cdc' },
] as const

const Coin = ({ x = 0, y = 0, size = 1 }: { x?: number; y?: number; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`}>
    <circle r={14} fill="#ffd43b" stroke={INK} strokeWidth={4} />
    <path
      d="M 0 -7.500 L 2.200 -2.500 L 7.500 -2 L 3.500 1.700 L 4.700 7 L 0 4.200 L -4.700 7 L -3.500 1.700 L -7.500 -2 L -2.200 -2.500 Z"
      fill="#e0a02a"
    />
  </g>
)
/** I gettoni nello scrigno, e quelli che saltano fuori: [x, altezza, ritardo]. */
const HEAP = [
  [-118, -4],
  [-88, -12],
  [-58, -8],
  [-28, -16],
  [4, -11],
  [34, -17],
  [64, -9],
  [94, -13],
  [120, -5],
] as const
const JUMPS = [
  [-120, -92, 0],
  [-76, -128, 60],
  [-34, -104, 20],
  [8, -140, 90],
  [46, -110, 40],
  [88, -132, 110],
  [126, -88, 70],
] as const

function useHeight() {
  const ref = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setHeight((WIDTH * box.clientHeight) / (box.clientWidth || 1))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, height }
}

type Props = {
  n: number
  open: boolean
  /** Quante mandate ha, e quante sono già fatte. */
  turns: number
  done: number
  svg: Ref<SVGSVGElement>
  label: string
  /** La serratura. */
  children: ReactNode
}

/** Lo scrigno, con il coperchio che si apre e i gettoni che saltano fuori. */
export function Chest({ n, open, turns, done, svg, label, children }: Props) {
  const { ref, height } = useHeight()
  const { wood, dark, lid } = WOODS[n % WOODS.length]!
  // La cassa è alta quanto serve alla serratura; il resto va al coperchio, con un po' di posto per aprirsi.
  const box = Math.max(314, Math.min(380, height * 0.74))
  const cover = Math.max(34, Math.min(120, height - box - 40))
  /** Di quanto si alza il coperchio: dove c'è poco posto si apre meno, così non copre i numeri. */
  const rise = Math.max(20, Math.min(42, height - box - cover))
  const lift = `translateY(${-0.43 * rise}px) rotate(${-0.095 * rise}deg)`
  const top = -box
  return (
    <div ref={ref} className={css.room}>
      {height > 0 && (
        <svg ref={svg} viewBox={`-180 ${-height} ${WIDTH} ${height}`} className={css.chest} role="img" aria-label={label}>
          <g key={n} className={css.arrive}>
            <path d={`M -160 ${top + 10} L 160 ${top + 10} L 160 ${top - cover * 0.5} L -160 ${top - cover * 0.5} Z`} fill={INK} />
            {open && (
              <g transform={`translate(0 ${top})`}>
                <path d="M -164 6 L -164 -22 L 164 -22 L 164 6 Z" fill="#a8641f" />
                {HEAP.map(([x, y]) => (
                  <Coin key={x} x={x} y={y} size={1.25} />
                ))}
              </g>
            )}
            <g className={css.lid} style={{ transformOrigin: `-168px ${top}px`, transform: open ? lift : undefined }}>
              <path
                d={`M -172 ${top + 2} L -172 ${top - cover * 0.42} Q -172 ${top - cover} ${-172 + cover * 0.8} ${top - cover} L ${172 - cover * 0.8} ${top - cover} Q 172 ${top - cover} 172 ${top - cover * 0.42} L 172 ${top + 2} Z`}
                fill={lid}
                stroke={INK}
                strokeWidth={6}
                strokeLinejoin="round"
              />
              <path
                d={`M ${-158 + cover * 0.75} ${top - cover + 13} L ${20 - cover * 0.2} ${top - cover + 13}`}
                stroke="#ffffff"
                strokeWidth={6}
                strokeLinecap="round"
                opacity={0.4}
              />
              {[-112, 112].map((x) => (
                <rect key={x} x={x - 13} y={top - cover + 1} width={26} height={cover} fill="#ffc94d" stroke={INK} strokeWidth={5} />
              ))}
              <rect x={-175} y={top - 15} width={350} height={20} rx={6} fill="#ffc94d" stroke={INK} strokeWidth={5} />
            </g>
            <rect x={-172} y={top + 4} width={344} height={box - 8} rx={14} fill={wood} stroke={INK} strokeWidth={6} />
            {[0.27, 0.52, 0.77].map((part) => (
              <path key={part} d={`M -168 ${top + box * part} L 168 ${top + box * part}`} stroke={dark} strokeWidth={5} />
            ))}
            {[-1, 1].map((side) =>
              [
                [top + 7, 1],
                [-7, -1],
              ].map(([y, down]) => (
                <g key={`${side},${down}`} transform={`translate(${side * 169} ${y}) scale(${-side} ${down})`}>
                  <path d="M 0 0 L 46 0 L 0 46 Z" fill="#ffc94d" stroke={INK} strokeWidth={5} strokeLinejoin="round" />
                  <circle cx={12} cy={12} r={4} fill={INK} />
                </g>
              )),
            )}
            <g transform={`translate(0 ${-box / 2})`}>{children}</g>
            {turns > 1 && (
              <g transform={`translate(-150 ${top + 70})`}>
                {Array.from({ length: turns }, (_, i) => (
                  <circle key={i} cy={i * 25} r={9} fill={i < done ? '#7dff8a' : '#6b2a3f'} stroke={INK} strokeWidth={4} />
                ))}
              </g>
            )}
            {open &&
              JUMPS.map(([x, y, delay]) => (
                <g key={x} transform={`translate(0 ${top - 10})`}>
                  <g className={css.jump} style={{ '--x': `${x}px`, '--y': `${y}px`, animationDelay: `${delay}ms` } as React.CSSProperties}>
                    <Coin size={1.2} />
                  </g>
                </g>
              ))}
          </g>
        </svg>
      )}
    </div>
  )
}
