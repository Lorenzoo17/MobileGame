import { useEffect, useRef, useState } from 'react'
import { MIN_GAP_MS, PUMP_MS, tapsRules, type TapsData, type TapsMove } from '../../../../shared/quick/taps.ts'
import { sum } from '../../../../shared/quick/common.ts'
import { play } from '../../../audio/engine.ts'
import { Buddy } from '../fair/Buddy.tsx'
import { secondsText } from '../games/words.ts'
import { Count, Fair, Finger, INK, makeQuick, Scene, Stage, useKeys, YELLOW, type QuickLastProps, type QuickPlayProps } from './Quick.tsx'

/** Il pallone cresce tanto all'inizio e poco alla fine: c'è sempre posto per un altro tocco. */
const sizeOf = (taps: number) => 20 + 66 * (1 - Math.exp(-taps / 75))

function Balloon({
  x,
  y,
  taps,
  color,
  shape,
}: { x: number; y: number; taps: number } & Pick<QuickLastProps<TapsData, TapsMove>, 'color' | 'shape'>) {
  const size = sizeOf(taps)
  return (
    <g transform={`translate(${x} ${y - size / 2})`}>
      <path d={`M0 ${size / 2 - 1}l-3.4 5h6.8z`} fill={color} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" />
      <Buddy color={color} shape={shape} size={size} edge={1} />
    </g>
  )
}
/** La pompa: il manico scende a ogni tocco. */
const Pump = ({ x, y, down }: { x: number; y: number; down: boolean }) => (
  <g transform={`translate(${x} ${y})`} stroke={INK} strokeWidth="1.4" strokeLinejoin="round">
    <path d="M0 0V-14" strokeWidth="5" strokeLinecap="round" />
    <path d="M0 0V-14" stroke="#ff8270" strokeWidth="2.6" strokeLinecap="round" />
    <g transform={`translate(24 ${down ? 7 : 0})`}>
      <rect x="-1.6" y="-20" width="3.2" height="24" fill="#fff4e0" />
      <rect x="-9" y="-23" width="18" height="5" rx="2.5" fill={YELLOW} />
    </g>
    <rect x="17" y="-6" width="14" height="22" rx="3" fill="#7a2fb5" />
    <path d="M17 12Q4 20 0 0" fill="none" strokeWidth="4" />
    <rect x="12" y="15" width="24" height="5" rx="2.5" fill="#ff5a5f" />
  </g>
)

function Play({ color, shape, save, finish, error }: QuickPlayProps<TapsData, TapsMove>) {
  const taps = useRef<number[]>([])
  const last = useRef(0)
  const [count, setCount] = useState(0)
  const [over, setOver] = useState(false)

  const tap = () => {
    const now = Math.round(performance.now())
    if (over || (taps.current.length && now - last.current < MIN_GAP_MS)) return
    const gap = taps.current.length ? now - last.current : 0
    if (sum(taps.current) + gap > PUMP_MS) return
    taps.current.push(gap)
    last.current = now
    save({ taps: [...taps.current] })
    setCount(taps.current.length)
    play('quick.pump', { n: Math.floor(taps.current.length / 10) })
  }
  useKeys({ ' ': tap })
  const started = count > 0
  useEffect(() => {
    if (!started) return
    const ticks = [3, 2, 1].map((left) => setTimeout(() => play('game.tick'), PUMP_MS - left * 1000))
    const end = setTimeout(() => {
      setOver(true)
      play('game.win')
      finish({ taps: [...taps.current] })
    }, PUMP_MS)
    return () => [...ticks, end].forEach(clearTimeout)
  }, [started]) // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Stage
      sky="#74ccff"
      sign={
        <>
          <Count>{count}</Count> {count === 1 ? 'tocco' : 'tocchi'}
        </>
      }
      clock={started ? PUMP_MS : null}
      hint={started ? null : 'Tocca più veloce che puoi!'}
      over={over ? 'Tempo!' : null}
      error={error}
      onPointerDown={tap}
    >
      <Scene
        label={`Il pallone gonfiato con ${count} tocchi`}
        back={(high) => <Fair high={high} tents="#5cb3ec" ground="#6fcf7c" floor={34} />}
      >
        {(high) => (
          <>
            <Balloon x={50} y={high - 45} taps={count} color={color} shape={shape} />
            <Pump x={50} y={high - 30} down={count % 2 === 1} />
          </>
        )}
      </Scene>
    </Stage>
  )
}

function Last({ move, color, shape }: QuickLastProps<TapsData, TapsMove>) {
  return (
    <svg viewBox="0 0 100 96" style={{ background: '#74ccff' }}>
      <path d="M-100 88h300v200h-300z" fill="#6fcf7c" />
      <Balloon x={50} y={90} taps={move.taps.length} color={color} shape={shape} />
    </svg>
  )
}

const Sky = <rect width="100" height="100" fill="#74ccff" />
export const tapsClient = makeQuick({
  id: 'tocchi',
  rules: tapsRules,
  Play,
  Last,
  title: 'I palloni',
  detail: (_data, { taps }) => (taps.length > 1 ? `uno ogni ${secondsText(sum(taps) / (taps.length - 1))}` : ''),
  guide: [
    {
      text: 'Tocca tanto',
      art: (
        <>
          {Sky}
          <Balloon x={50} y={52} taps={6} color="#ff8270" shape="tondo" />
          <Finger x={50} y={62} />
        </>
      ),
    },
    {
      text: 'Il pallone cresce',
      art: (
        <>
          {Sky}
          <Balloon x={50} y={88} taps={95} color="#ff8270" shape="tondo" />
        </>
      ),
    },
    {
      text: '10 secondi',
      art: (
        <>
          {Sky}
          <circle cx="50" cy="52" r="33" fill="#fff" stroke={INK} strokeWidth="6" />
          <path d="M50 52V19A33 33 0 0 1 78 69z" fill={YELLOW} />
          <path d="M50 52V28M50 52l16 10" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        </>
      ),
    },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di tocchi vince chi ha fatto prima l’ultimo.',
})
