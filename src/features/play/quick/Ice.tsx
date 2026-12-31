import { useRef, useState } from 'react'
import { seconds } from '../../../../shared/quick/common.ts'
import {
  beginIce,
  HEART,
  ICE_READ,
  icePoints,
  iceRules,
  playIce,
  readTilt,
  stepIce,
  type Ice,
  type IceData,
  type IceMove,
} from '../../../../shared/quick/ice.ts'
import { play } from '../../../audio/engine.ts'
import { secondsText } from '../games/words.ts'
import {
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  Stage,
  useDrag,
  useKeys,
  useTicks,
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Clouds } from './decor.tsx'

/** Mezzo vassoio, in unità del disegno; e di quanti gradi si vede inclinare. */
const HALF = 40
const TURN = 11
/** Se nessuno tocca, si comincia lo stesso. */
const WAIT_TICKS = seconds(6)
/** Il cubetto si scioglie: parte grande e si rimpicciolisce. */
const sizeOf = (tick: number) => 0.72 + 0.5 * 0.5 ** (tick / seconds(20))

const Tray = () => (
  <g stroke={INK} strokeWidth="1.4" strokeLinejoin="round">
    <path d={`M${-HALF - 2} 0H${HALF + 2}l-4 5H${-HALF + 2}z`} fill="#d5dbea" />
    <path d={`M${-HALF + 1} 3.6H${HALF - 1}`} stroke="#fff" strokeWidth="1" strokeLinecap="round" />
    <path d={`M${-HALF * HEART} 0H${HALF * HEART}V2.6H${-HALF * HEART}z`} fill={YELLOW} />
    {[-1, 1].map((s) => (
      <circle key={s} cx={s * (HALF + 2.4)} cy=".6" r="2" fill={YELLOW} />
    ))}
  </g>
)
/** Il cubetto, appoggiato su y = 0, con la faccina di chi ha paura di cadere. */
const Cube = ({ scared }: { scared?: boolean }) => (
  <g stroke={INK} strokeWidth="1.3" strokeLinejoin="round">
    <path d="M-10.4 0q-1.4-2 1.4-2h18q2.8 0 1.4 2z" fill="#8fdcf5" strokeWidth=".9" />
    <rect x="-8.5" y="-17" width="17" height="17" rx="3.4" fill="#c9f1ff" />
    <path d="M8-13V-3.6Q8-.6 5-.6H-5.4Q3-2.6 4.6-7T8-13z" fill="#7fcdf0" stroke="none" opacity=".8" />
    <path d="M-5.6-10v-2.4q0-1.8 1.8-1.8h2.6" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M3.4-14.4l1.8 1.8M-6-3.4l1.4 1.4" stroke="#fff" strokeWidth="1" strokeLinecap="round" />
    <g fill={INK} stroke="none">
      <ellipse cx="-3" cy="-8" rx="1.1" ry={scared ? 1.9 : 1.5} />
      <ellipse cx="3" cy="-8" rx="1.1" ry={scared ? 1.9 : 1.5} />
      <g fill="#ff8fb8" opacity=".7">
        <ellipse cx="-5.4" cy="-5.4" rx="1.3" ry=".8" />
        <ellipse cx="5.4" cy="-5.4" rx="1.3" ry=".8" />
      </g>
    </g>
    {scared ? (
      <ellipse cy="-4" rx="1.6" ry="1.4" fill={INK} stroke="none" />
    ) : (
      <path d="M-2-4.8q2 1.8 4 0" fill="none" strokeLinecap="round" />
    )}
  </g>
)
/** La mano che regge il vassoio da sotto, con le dita aperte. */
const Hand = ({ color }: { color: string }) => (
  <g stroke={INK} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
    <path d="M-7 22h14l9 140h-32z" fill="#fff4e0" />
    <path d="M-10 6q-4 0-3 4l5 11q1 2 4 2h8q3 0 4-2l5-11q1-4-3-4z" fill={color} />
    <path d="M-5 7v6M0 7v6M5 7v6" fill="none" />
    <path d="M-8 22H8v5H-8z" fill={YELLOW} />
  </g>
)

/** L'inverno: le montagne innevate, i fiocchi e la neve per terra. */
const Winter = ({ high }: { high: number }) => {
  const y = high - 24
  return (
    <>
      <Fair high={high} tents="#9fd8f5" ground="#e4f6ff" floor={24} flowers={false}>
        <Clouds
          at={[
            [14, 34, 0.9],
            [88, 44, 0.8],
          ]}
        />
        <g stroke="#8cc6e6" strokeWidth=".7" strokeLinejoin="round">
          <path d={`M-6 ${y}L22 ${y - 56} 50 ${y}zM42 ${y}L74 ${y - 66} 108 ${y}z`} fill="#a9d9f2" />
          <path d={`M22 ${y - 56}L13 ${y - 38}l5 4 4-5 5 5 5-5zM74 ${y - 66}L63 ${y - 43}l6 4 5-5 6 5 6-6z`} fill="#fff" />
        </g>
      </Fair>
      <g stroke="#fff" strokeWidth=".9" strokeLinecap="round">
        {(
          [
            [9, 56, 1],
            [26, 44, 0.8],
            [91, 68, 1.1],
            [70, 38, 0.7],
            [6, 92, 0.8],
            [94, 104, 0.8],
            [20, 74, 0.6],
          ] as const
        ).map(([x, top, size]) => (
          <path key={x} d="M0-3V3M-2.6-1.5L2.6 1.5M2.6-1.5L-2.6 1.5" transform={`translate(${x} ${top}) scale(${size})`} />
        ))}
      </g>
      <path d={`M-2 ${high + 2}V${high - 9}Q14 ${high - 15} 27 ${high - 6}T60 ${high - 5} 102 ${high - 10}V${high + 2}z`} fill="#fff" />
    </>
  )
}
function Play({ data, color, save, finish, error }: QuickPlayProps<IceData, IceMove>) {
  const [w] = useState(beginIce)
  const run = useRef({ on: false, idle: 0, finger: 0, target: 0, was: { x: 0, lean: 0 }, fall: 0, tilt: [] as number[] })
  const [points, setPoints] = useState(0)
  const [on, setOn] = useState(false)
  const [scared, setScared] = useState(false)
  const [over, setOver] = useState(false)
  const tray = useRef<SVGGElement>(null)
  const cube = useRef<SVGGElement>(null)
  const knob = useRef<SVGGElement>(null)

  const start = () => {
    if (run.current.on) return
    run.current.on = true
    setOn(true)
  }
  const drag = useDrag((dx) => {
    start()
    run.current.finger = within(run.current.finger + dx * 2.6, -1, 1)
  })
  const nudge = (by: number) => () => {
    start()
    run.current.finger = within(run.current.finger + by, -1, 1)
  }
  useKeys({ ArrowLeft: nudge(-0.2), ArrowRight: nudge(0.2) })

  useTicks(
    () => {
      const r = run.current
      if (!r.on && ++r.idle > WAIT_TICKS) start()
      if (!r.on || w.over) return false
      if (w.tick % ICE_READ === 0) {
        const next = readTilt(r.finger)
        r.tilt.push(next - r.target)
        r.target = next
        save({ tilt: [...r.tilt] })
      }
      r.was = { x: w.x, lean: w.lean }
      stepIce(data, w, r.target)
      if (w.tick % 6 === 0) {
        setPoints(icePoints(w))
        const near = Math.abs(w.x) > 0.68
        if (near && !scared) play('quick.slide')
        setScared(near)
      }
      if (w.over) {
        setPoints(icePoints(w))
        setOver(true)
        const fell = Math.abs(w.x) >= 1
        play(fell ? 'quick.crack' : 'game.win')
        if (fell) play('game.over', { after: 450 })
        finish({ tilt: [...r.tilt] })
      }
      return !w.over
    },
    (part, gap) => {
      const { was } = run.current
      const lean = was.lean + (w.lean - was.lean) * part
      const x = was.x + (w.x - was.x) * part
      if (w.over && Math.abs(w.x) >= 1) run.current.fall = Math.min(1, run.current.fall + gap / 520)
      const fall = run.current.fall
      const side = Math.sign(w.x) || 1
      const size = sizeOf(w.tick)
      setAt(tray.current, `rotate(${lean * TURN})`)
      setAt(
        cube.current,
        `translate(${x * HALF + side * fall * 16} ${fall ** 2 * 76}) rotate(${side * fall * 150} 0 ${-8 * size}) scale(${size})`,
      )
      setAt(knob.current, `translate(${run.current.finger * 30} 0)`)
    },
  )
  return (
    <Stage
      sky="#bfeaff"
      sign={
        <>
          <Count>{points}</Count> punti
        </>
      }
      hint={on ? null : 'Trascina il dito per inclinare il vassoio'}
      over={over ? (Math.abs(w.x) >= 1 ? 'Caduto!' : 'Sciolto!') : null}
      error={error}
      {...drag}
    >
      <Scene label="Il cubetto di ghiaccio sul vassoio che dondola" back={(high) => <Winter high={high} />}>
        {(high) => (
          <>
            <g transform={`translate(50 ${high * 0.52})`}>
              <Hand color={color} />
              <g ref={tray}>
                <Tray />
                <g ref={cube}>
                  <Cube scared={scared || over} />
                </g>
              </g>
            </g>
            <g transform={`translate(50 ${high - 13})`} opacity={on ? 1 : 0}>
              <path d="M-34 0H34" stroke={INK} strokeWidth="7" strokeLinecap="round" />
              <path d="M0-2V2" stroke="#8d86b5" strokeWidth="1.6" strokeLinecap="round" />
              <g ref={knob}>
                <circle r="6" fill={YELLOW} stroke={INK} strokeWidth="1.6" />
              </g>
            </g>
          </>
        )}
      </Scene>
    </Stage>
  )
}

/** Dov'era il cubetto in ogni momento: la fascia gialla è la zona al centro. */
function Last({ data, move, color }: QuickLastProps<IceData, IceMove>) {
  const spots: number[] = []
  playIce(data, move, (w) => {
    if (w.tick % 4 === 0 || w.over) spots.push(w.x)
  })
  const line = spots.map((x, i) => `${4 + (92 * i) / Math.max(1, spots.length - 1)} ${36 - within(x, -1, 1) * 30}`).join('L')
  return (
    <svg viewBox="0 0 100 72" style={{ background: '#e8f8ff' }}>
      <rect y={36 - 30 * HEART} width="100" height={60 * HEART} fill={YELLOW} opacity=".55" />
      <path d="M4 6H96M4 66H96" stroke="#ff5a5f" strokeWidth="1.4" strokeDasharray="3 3" />
      <path d={`M${line}`} fill="none" stroke={INK} strokeWidth="4" strokeLinejoin="round" strokeLinecap="round" />
      <path d={`M${line}`} fill="none" stroke={color} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

const Pose = ({ lean, x, scared, children }: { lean: number; x: number; scared?: boolean; children?: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#bfeaff" />
    <g transform="translate(50 50)">
      <Hand color="#ff8270" />
      <g transform={`rotate(${lean})`}>
        <Tray />
        <g transform={`translate(${x} 0) scale(1.15)`}>
          <Cube scared={scared} />
        </g>
      </g>
    </g>
    {children}
  </>
)
const Way = ({ to }: { to: 1 | -1 }) => (
  <path
    d={`M${50 - to * 14} 84h${to * 28}m${-to * 8}-7l${to * 8} 7l${-to * 8} 7`}
    fill="none"
    stroke={INK}
    strokeWidth="5"
    strokeLinecap="round"
    strokeLinejoin="round"
  />
)
export const iceClient = makeQuick({
  id: 'ghiaccio',
  rules: iceRules,
  Play,
  Last,
  title: 'Dove scivolava',
  detail(data, move) {
    const end: Ice | null = playIce(data, move)
    return end ? `${secondsText((end.tick * 1000) / 60, 1)}, al centro per il ${Math.round((100 * end.heart) / end.tick)}%` : ''
  },
  guide: [
    { text: 'Scivola di là', art: <Pose lean={14} x={22} scared /> },
    {
      text: 'Trascina di qua',
      art: (
        <Pose lean={-10} x={16}>
          <Way to={-1} />
          <Finger x={70} y={74} size={0.7} />
        </Pose>
      ),
    },
    { text: 'Centro: doppio', art: <Pose lean={0} x={0} /> },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di punti vince chi ha resistito di più.',
})
