import { useRef, useState } from 'react'
import { BALLOONS, ORDER_LIMIT_MS, orderRules, SLIP_MS, type OrderData, type OrderMove } from '../../../../shared/quick/order.ts'
import { play } from '../../../audio/engine.ts'
import { secondsText } from '../games/words.ts'
import {
  CORAL,
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  MINT,
  Scene,
  spotOf,
  Stage,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Clouds, Sun } from './decor.tsx'
import css from './Quick.module.css'

const COLORS = [YELLOW, '#ff8270', MINT, '#ffa6d5', '#ffffff']
/** Il campo comincia sotto il cartello e lascia un filo d'aria in fondo. */
const TOP = 21
const placeOf = ([x, y]: readonly [number, number], high: number): [number, number] => [x / 10, TOP + (y * (high - TOP - 3)) / 1000]
/** Fin dove arriva il tocco, dal centro del palloncino. */
const REACH = 11.5

/** Un palloncino col suo numero: largo 17, con il centro in (0, 0). */
const Balloon = ({ n, color }: { n: number; color: string }) => (
  <>
    <path d="M0 11q2 2 0 4t0 3" fill="none" stroke={INK} strokeWidth=".7" />
    <path d="M0 8.6l-2.2 3.2h4.4z" fill={color} stroke={INK} strokeWidth=".9" strokeLinejoin="round" />
    <ellipse rx="8.4" ry="9.4" fill={color} stroke={INK} strokeWidth="1" />
    <path d="M7.8-1.6Q8.4 7.6-1 8.8-6 8.4-7.2 4.4 4.4 8 7.8-1.6z" fill={INK} opacity=".13" />
    <path d="M-5.6-3q.8-3 3.2-4.2" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" opacity=".9" />
    <circle cx="-6" cy="-.4" r=".7" fill="#fff" opacity=".9" />
    <text y="3.3" fontSize="9.4" fontWeight="900" textAnchor="middle" fill={INK}>
      {n}
    </text>
  </>
)
const Bang = ({ color }: { color: string }) => (
  <path
    d="M0-11l2.6 6 6-3.4-2.6 6.2 6 2.2-6 2.2 2.6 6-6-3-2.6 6-2.6-6-6 3 2.6-6-6-2.2 6-2.2L-8.6-8.4l6 3.4z"
    fill={color}
    stroke={INK}
    strokeWidth=".9"
    strokeLinejoin="round"
  />
)

const ORDER = Array.from({ length: BALLOONS }, (_, i) => BALLOONS - 1 - i)

function Play({ data, startedAt, save, finish, error }: QuickPlayProps<OrderData, OrderMove>) {
  const done = useRef({ popped: 0, wrong: 0 })
  const [{ popped, wrong }, setDone] = useState(done.current)
  const [ms, setMs] = useState(0)
  const [slip, setSlip] = useState<{ at: number; key: number } | null>(null)
  const over = popped === BALLOONS
  const clock = () => Math.min(ORDER_LIMIT_MS, Math.max(0, Date.now() - startedAt))
  useTicks(
    () => true,
    () => {
      if (done.current.popped < BALLOONS) setMs(Math.floor(clock() / 100) * 100)
    },
  )
  const tap = (event: React.PointerEvent<HTMLElement>) => {
    const next = done.current.popped
    if (next === BALLOONS) return
    const [x, y] = spotOf(event)
    const high = (100 * event.currentTarget.clientHeight) / event.currentTarget.clientWidth
    // Il palloncino intero più vicino al dito; nel vuoto non succede niente.
    let hit = -1
    let best = REACH
    data.spots.forEach((spot, i) => {
      if (i < next) return
      const [a, b] = placeOf(spot, high)
      const far = Math.hypot(a - x, b - y)
      if (far < best) [hit, best] = [i, far]
    })
    if (hit < 0) return
    const now = clock()
    const right = hit === next
    done.current = right ? { popped: next + 1, wrong: done.current.wrong } : { popped: next, wrong: done.current.wrong + 1 }
    setDone(done.current)
    play(right ? 'quick.pop' : 'quick.bad', { n: next })
    if (!right) setSlip({ at: hit, key: done.current.wrong })
    if (done.current.popped < BALLOONS) return save({ ...done.current, ms: ORDER_LIMIT_MS })
    setMs(now)
    play('game.win', { after: 150 })
    finish({ ...done.current, ms: now })
  }
  return (
    <Stage
      sky="#8edcff"
      sign={
        over ? (
          <Count>{secondsText(ms + wrong * SLIP_MS)}</Count>
        ) : (
          <>
            Cerca il <Count>{popped + 1}</Count>
            <span className={css.aside}>{secondsText(ms + wrong * SLIP_MS, 1)}</span>
          </>
        )
      }
      over={over ? 'Tutti!' : null}
      error={error}
      onPointerDown={tap}
    >
      <Scene
        label={`Palloncini numerati: cerca il ${popped + 1}`}
        back={(high) => (
          <Fair high={high} tents="#74cdf5" ground="#7ed491" floor={16}>
            <Sun x={86} y={34} />
            <Clouds
              at={[
                [14, 40, 0.9],
                [66, 58, 0.8],
                [30, 82, 0.7],
                [92, 96, 0.9],
              ]}
            />
          </Fair>
        )}
      >
        {(high) =>
          // I numeri bassi si disegnano per ultimi: chi tocca prima sta sempre davanti.
          ORDER.map((i) => {
            const [x, y] = placeOf(data.spots[i]!, high)
            const color = COLORS[(i * 3) % 5]!
            if (i < popped - 1) return null
            return (
              <g key={i} transform={`translate(${x} ${y})`}>
                {i === popped - 1 ? (
                  <g key="bang" className={css.burst}>
                    <Bang color={color} />
                  </g>
                ) : (
                  <g key={slip?.at === i ? slip.key : 'su'} className={slip?.at === i ? css.shake : undefined}>
                    <Balloon n={i + 1} color={color} />
                  </g>
                )}
              </g>
            )
          })
        }
      </Scene>
      {slip && (
        <p key={slip.key} className={css.fine}>
          +{SLIP_MS / 1000} secondi
        </p>
      )}
    </Stage>
  )
}

/** Quanti ne ha scoppiati: in fila, dall'1 al 20. */
function Last({ move, color }: QuickLastProps<OrderData, OrderMove>) {
  return (
    <svg viewBox="0 0 100 84" style={{ background: '#8edcff' }}>
      {Array.from({ length: BALLOONS }, (_, i) => (
        <g key={i} transform={`translate(${10 + (i % 5) * 20} ${11 + Math.floor(i / 5) * 20.5}) scale(.86)`}>
          {i < move.popped ? (
            <Balloon n={i + 1} color={color} />
          ) : (
            <circle r="7" fill="none" stroke="#fff" strokeWidth="1.6" strokeDasharray="3 3" />
          )}
        </g>
      ))}
    </svg>
  )
}

const Few = ({ popped = 0, wrong }: { popped?: number; wrong?: boolean }) => (
  <>
    <rect width="100" height="100" fill="#8edcff" />
    {(
      [
        [28, 30],
        [72, 26],
        [30, 74],
        [74, 70],
      ] as const
    ).map(([x, y], i) => (
      <g key={i} transform={`translate(${x} ${y}) scale(2)`}>
        {i < popped ? <Bang color={COLORS[i]!} /> : <Balloon n={[1, 3, 2, 4][i]!} color={wrong && i === 1 ? CORAL : COLORS[i]!} />}
      </g>
    ))}
  </>
)
export const orderClient = makeQuick({
  id: 'palloncini',
  rules: orderRules,
  Play,
  Last,
  title: 'I palloncini',
  detail: (_data, { popped, wrong }) =>
    `${popped < BALLOONS ? `${popped} su ${BALLOONS}, ` : ''}${wrong ? `${wrong} ${wrong === 1 ? 'errore' : 'errori'}` : 'nessun errore'}`,
  guide: [
    {
      text: 'Prima l’1',
      art: (
        <>
          <Few />
          <Finger x={32} y={42} size={0.9} />
        </>
      ),
    },
    {
      text: 'Poi il 2, il 3…',
      art: (
        <>
          <Few popped={1} />
          <Finger x={34} y={80} size={0.7} />
        </>
      ),
    },
    {
      text: 'Errore: +2 s',
      art: (
        <>
          <Few popped={1} wrong />
          <path d="M58 12l28 28m0-28L58 40" stroke={INK} strokeWidth="6" strokeLinecap="round" />
        </>
      ),
    },
  ],
  retry: 'Altri palloncini',
  tiebreak: 'A parità di tempo vince chi ha sbagliato di meno.',
})
