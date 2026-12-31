import { useRef, useState } from 'react'
import { TICK_MS } from '../../../../shared/quick/common.ts'
import {
  beginFly,
  FLUTTER_POINTS,
  FLUTTERS,
  flutterOut,
  FLY_POINTS,
  FLY_TICKS,
  flyRules,
  MISS_POINTS,
  placeOn,
  playFly,
  stepFly,
  swat,
  TALL,
  TAP_GAP,
  type FlyData,
  type FlyMove,
  type Point,
  type Swat,
} from '../../../../shared/quick/fly.ts'
import { calm as STILL } from '../../../lib/calm.ts'
import { play } from '../../../audio/engine.ts'
import {
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  spotOf,
  Stage,
  useTicks,
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Clouds, Sun } from './decor.tsx'
import css from './Quick.module.css'

const WINGS = ['#ff7fb8', '#7a5cff', '#ff8a3d']
/** Quanto si guarda la mosca prima che parta il tempo. */
const READY_TICKS = 70
/** Il campo sta in mezzo fra il cartello e il fondo. */
const topOf = (high: number) => Math.max(20, 20 + (high - 20 - TALL) / 2)

/** La mosca vista dall'alto, che guarda in su: larga circa 15. */
const Bug = ({ wings }: { wings?: React.Ref<SVGGElement> }) => (
  <g stroke={INK} strokeWidth="1" strokeLinejoin="round" strokeLinecap="round">
    <path d="M-4-1l-4-2M-4 2l-4.4 1M-3.4 4.6l-3.6 3M4-1l4-2M4 2l4.4 1M3.4 4.6l3.6 3" fill="none" />
    <g ref={wings}>
      <path d="M-1.5 0Q-11 1-8.6 8-4 10-1 2zM1.5 0Q11 1 8.6 8 4 10 1 2z" fill="#eaf7ff" />
    </g>
    <ellipse cy="2" rx="4" ry="5.4" fill="#5b4a94" />
    <circle cy="-4" r="3.6" fill="#5b4a94" />
    <circle cx="-2.5" cy="-5" r="2.3" fill="#ff5a5f" />
    <circle cx="2.5" cy="-5" r="2.3" fill="#ff5a5f" />
  </g>
)
const Flutter = ({ color, wings }: { color: string; wings?: React.Ref<SVGGElement> }) => (
  <g stroke={INK} strokeWidth="1" strokeLinejoin="round" strokeLinecap="round">
    <g ref={wings}>
      <path d="M-1-1Q-7-11-10.5-6-11 0-1 1zM1-1Q7-11 10.5-6 11 0 1 1z" fill={color} />
      <path d="M-1 1Q-9 2-7 7-3 10-1 3zM1 1Q9 2 7 7 3 10 1 3z" fill={YELLOW} />
    </g>
    <path d="M0-4V6" strokeWidth="2.6" />
    <path d="M0-4l-2.4-3.4M0-4l2.4-3.4" fill="none" />
  </g>
)

/**
 * Il battito delle ali, disegnato insieme al volo: con un'animazione del CSS il browser terrebbe il corpo come una foto
 * scattata quando era ancora piccolissimo, e ingrandendolo si vedrebbe sgranato. every: millisecondi per un battito.
 */
const flap = (node: SVGGElement | null, every: number) =>
  setAt(node, `scale(${STILL ? 1 : 0.775 + 0.225 * Math.cos((performance.now() * 2 * Math.PI) / every)} 1)`)

const WORTH: Record<Swat, number> = { mosca: FLY_POINTS, farfalla: FLUTTER_POINTS, vuoto: MISS_POINTS }
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

function Play({ data, save, finish, error }: QuickPlayProps<FlyData, FlyMove>) {
  const [w] = useState(beginFly)
  const run = useRef({ ready: 0, last: 0, taps: [] as FlyMove['taps'] })
  const [points, setPoints] = useState(0)
  const [on, setOn] = useState(false)
  const [over, setOver] = useState(false)
  const [notes, setNotes] = useState<{ key: number; at: Point; what: Swat }[]>([])
  const fly = useRef<SVGGElement>(null)
  const others = useRef<(SVGGElement | null)[]>([])
  const wings = useRef<SVGGElement>(null)
  const otherWings = useRef<(SVGGElement | null)[]>([])

  const tap = (event: React.PointerEvent<HTMLElement>) => {
    const r = run.current
    if (!on || w.over) return
    const gap = w.tick - r.last
    if (r.taps.length && gap < TAP_GAP) return
    const high = (100 * event.currentTarget.clientHeight) / event.currentTarget.clientWidth
    const [x, y] = spotOf(event)
    const at: Point = [Math.round(within(x, 0, 100) * 10) / 10, Math.round(within(y - topOf(high), 0, TALL) * 10) / 10]
    r.taps.push([gap, Math.round(at[0] * 10), Math.round(at[1] * 10)])
    r.last = w.tick
    save({ taps: [...r.taps] })
    const what = swat(data, w, at)
    setPoints(w.points)
    setNotes((all) => [...all.slice(-2), { key: r.taps.length, at, what }])
    play(what === 'mosca' ? 'quick.swat' : what === 'farfalla' ? 'quick.bad' : 'quick.whiff', { n: Math.min(10, w.caught) })
  }
  useTicks(
    () => {
      const r = run.current
      if (r.ready < READY_TICKS) {
        if (++r.ready === READY_TICKS) setOn(true)
        return true
      }
      if (w.over) return false
      stepFly(data, w)
      if ([3, 2, 1].some((left) => w.tick === FLY_TICKS - left * 60)) play('game.tick')
      if (FLUTTERS.includes(w.tick)) play('quick.show')
      if (w.over) {
        setOver(true)
        play('game.win')
        finish({ taps: [...r.taps] })
      }
      return !w.over
    },
    () => {
      const face = (path: readonly Point[], flight: { leg: number; at: number }) => {
        const [x, y] = placeOn(path, flight)
        const ahead = placeOn(path, { leg: flight.leg, at: Math.min(1, flight.at + 0.04) })
        const back = placeOn(path, { leg: flight.leg, at: Math.max(0, flight.at - 0.04) })
        return { x, y, turn: (Math.atan2(ahead[1] - back[1], ahead[0] - back[0]) * 180) / Math.PI + 90 }
      }
      // Appena presa non c'è: la prossima arriva crescendo.
      const come = w.away ? Math.max(0, 1 - w.away / 8) : 1
      const at = face(data.path, w.fly)
      setAt(fly.current, `translate(${at.x} ${at.y}) rotate(${at.turn}) scale(${1.15 * come})`)
      flap(wings.current, 180)
      others.current.forEach((node, i) => {
        const place = face(data.flutters[i]!, w.flutters[i]!)
        const grown = flutterOut(w, i) ? Math.min(1, (w.tick - FLUTTERS[i]!) / 20) : 0
        setAt(node, `translate(${place.x} ${place.y}) rotate(${Math.sin(place.turn / 60) * 18}) scale(${1.05 * grown})`)
        flap(otherWings.current[i] ?? null, 840)
      })
    },
  )
  return (
    <Stage
      sky="#ffd37a"
      sign={
        <>
          <Count>{points}</Count> punti
        </>
      }
      clock={on ? FLY_TICKS * TICK_MS : null}
      hint={on ? null : 'Tocca la mosca!'}
      over={over ? 'Tempo!' : null}
      error={error}
      onPointerDown={tap}
    >
      <Scene
        label="Una mosca che vola, fra le farfalle"
        back={(high) => (
          <Fair high={high} tents="#f7bd55" ground="#9ed36a" floor={20}>
            <Sun x={85} y={36} />
            <Clouds
              color="#fff1cf"
              at={[
                [15, 38, 0.9],
                [58, 52, 0.7],
                [8, 76, 0.7],
                [94, 82, 0.8],
              ]}
            />
          </Fair>
        )}
      >
        {(high) => (
          <g transform={`translate(0 ${topOf(high)})`}>
            {data.flutters.map((_, i) => (
              <g key={i} ref={(node) => void (others.current[i] = node)} transform="scale(0)">
                <Flutter color={WINGS[i]!} wings={(node) => void (otherWings.current[i] = node)} />
              </g>
            ))}
            <g ref={fly} transform="scale(0)">
              <Bug wings={wings} />
            </g>
            {notes.map(({ key, at, what }) => (
              <g key={key} transform={`translate(${within(at[0], 10, 90)} ${at[1]})`}>
                <g className={css.ripple}>
                  <circle r="8" fill="none" stroke={what === 'mosca' ? '#fff' : INK} strokeWidth="1.6" />
                </g>
                <text className={css.plus} y="-6" fontSize="10" fill={what === 'mosca' ? YELLOW : '#ff8270'}>
                  {signed(WORTH[what])}
                </text>
              </g>
            ))}
          </g>
        )}
      </Scene>
    </Stage>
  )
}

/** Dove sono finiti i tocchi: i pallini sulla mosca, le croci a vuoto. */
function Last({ data, move, color }: QuickLastProps<FlyData, FlyMove>) {
  const w = beginFly()
  const marks = move.taps.map(([gap, x, y]) => {
    for (let t = 0; t < gap; t++) stepFly(data, w)
    const what = swat(data, w, [x / 10, y / 10])
    return { x: x / 10, y: (y / 10) * 0.7, what }
  })
  return (
    <svg viewBox="-6 -4 112 92" style={{ background: '#ffd37a' }}>
      {marks.map(({ x, y, what }, i) =>
        what === 'mosca' ? (
          <circle key={i} cx={x} cy={y} r="4" fill={color} stroke={INK} strokeWidth="1.4" />
        ) : (
          <path key={i} d={`M${x - 2.4} ${y - 2.4}l4.8 4.8m0-4.8l-4.8 4.8`} stroke="#d9434a" strokeWidth="2.2" strokeLinecap="round" />
        ),
      )}
    </svg>
  )
}

const Shot = ({ children }: { children: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#ffd37a" />
    {children}
  </>
)
const Tag = ({ x, y, text, fill }: { x: number; y: number; text: string; fill: string }) => (
  <text x={x} y={y} className={css.plus} style={{ animation: 'none' }} fontSize="17" fill={fill}>
    {text}
  </text>
)
export const flyClient = makeQuick({
  id: 'mosca',
  rules: flyRules,
  Play,
  Last,
  title: 'I tocchi',
  detail(data, move) {
    const end = playFly(data, move)
    if (!end) return ''
    const bad = end.missed + end.brushed
    return `${end.caught} ${end.caught === 1 ? 'mosca' : 'mosche'}, ${bad} ${bad === 1 ? 'errore' : 'errori'}`
  },
  guide: [
    {
      text: 'Tocca la mosca',
      art: (
        <Shot>
          <g transform="translate(42 42) rotate(30) scale(2.8)">
            <Bug />
          </g>
          <Finger x={62} y={62} size={0.9} />
          <Tag x={74} y={26} text="+10" fill={YELLOW} />
        </Shot>
      ),
    },
    {
      text: 'Non le farfalle',
      art: (
        <Shot>
          <g transform="translate(46 58) rotate(-8) scale(2.8)">
            <Flutter color={WINGS[0]!} />
          </g>
          <Tag x={76} y={26} text="−10" fill="#ff8270" />
        </Shot>
      ),
    },
    {
      text: 'Né a vuoto',
      art: (
        <Shot>
          <g transform="translate(26 28) rotate(-40) scale(1.8)">
            <Bug />
          </g>
          <Finger x={62} y={58} size={0.9} />
          <Tag x={76} y={36} text="−5" fill="#ff8270" />
        </Shot>
      ),
    },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di punti vince chi ha preso più mosche.',
})
