import { useEffect, useRef, useState } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  beginInflate,
  INFLATE_MS,
  inflateRules,
  inflateTime,
  MIN_PRESS_MS,
  playInflate,
  press,
  type InflateData,
  type InflateMove,
  type Side,
} from '../../../../shared/quick/inflate.ts'
import { play } from '../../../audio/engine.ts'
import { Buddy } from '../fair/Buddy.tsx'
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
  Stage,
  useKeys,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Clouds } from './decor.tsx'
import css from './Quick.module.css'

const SIDES = ['sinistra', 'destra'] as const
const TINTS = [CORAL, '#3d8bff']
/** Il palloncino quando è pieno: ogni volta uno più grande. */
const FULL = [50, 60, 70]
const sizeOf = (balloon: number, part: number) => 16 + (FULL[balloon]! - 16) * Math.sqrt(part)

const Balloon = ({ size, color, shape }: { size: number; color: string; shape: AvatarShape }) => (
  <>
    <path d={`M0 ${size / 2 + 3}q3 5 0 9t1 9`} fill="none" stroke={INK} strokeWidth="1" strokeLinecap="round" />
    <path d={`M0 ${size / 2 - 1}l-3 5h6z`} fill={color} stroke={INK} strokeWidth="1.3" strokeLinejoin="round" />
    <Buddy color={color} shape={shape} size={size} edge={1} />
    <path
      d={`M${-size * 0.25} ${-size * 0.13}Q${-size * 0.21} ${-size * 0.24} ${-size * 0.11} ${-size * 0.28}`}
      fill="none"
      stroke="#fff"
      strokeWidth={size * 0.045}
      strokeLinecap="round"
      opacity=".75"
    />
  </>
)
const BITS = Array.from({ length: 12 }, (_, i) => ({ a: (i * Math.PI) / 6, far: 24 + ((i * 7) % 5) * 3 }))
/** I pezzi che volano via allo scoppio. */
const Burst = ({ color, still }: { color: string; still?: boolean }) => (
  <g className={still ? undefined : css.burst}>
    {BITS.map(({ a, far }, i) => (
      <path
        key={i}
        d="M-3-2q3-2 6 0l-1 5q-2 1-4 0z"
        transform={`translate(${Math.cos(a) * far} ${Math.sin(a) * far}) rotate(${i * 50})`}
        fill={i % 3 ? color : YELLOW}
        stroke={INK}
        strokeWidth=".9"
        strokeLinejoin="round"
      />
    ))}
    <text y="6" className={css.plus} style={{ animation: 'none' }} fontSize="17" fill={YELLOW}>
      BUM!
    </text>
  </g>
)

function Play({ data, color, shape, save, finish, error }: QuickPlayProps<InflateData, InflateMove>) {
  const run = useRef({ w: beginInflate(), presses: [] as number[], from: 0, last: 0, done: false })
  const [view, setView] = useState({ balloon: 0, air: 0, side: null as Side | null, slips: 0, presses: 0 })
  const [ms, setMs] = useState(0)
  const [over, setOver] = useState(false)
  const started = view.presses > 0
  const total = data.needs.length

  const end = () => {
    const r = run.current
    if (r.done) return
    r.done = true
    setMs(r.w.balloon === total ? r.w.ms : INFLATE_MS)
    setOver(true)
    play('game.win', { after: 250 })
    finish({ presses: [...r.presses] })
  }
  const push = (side: Side) => {
    const r = run.current
    const at = Math.round(performance.now())
    const gap = r.presses.length ? at - r.last : 0
    if (r.done || (r.presses.length && gap < MIN_PRESS_MS) || r.w.ms + gap > INFLATE_MS) return
    if (!r.presses.length) r.from = at
    r.last = at
    r.presses.push(gap * 2 + side)
    save({ presses: [...r.presses] })
    const what = press(data, r.w, side, gap)
    play(what === 'scoppio' ? 'quick.burst' : what === 'perde' ? 'quick.leak' : 'quick.pump', { n: Math.floor(r.w.air / 5) })
    setView({ balloon: r.w.balloon, air: r.w.air, side: r.w.side, slips: r.w.slips, presses: r.presses.length })
    if (r.w.balloon === total) end()
  }
  useKeys({ ArrowLeft: () => push(0), ArrowRight: () => push(1) })
  const latest = useRef(end)
  latest.current = end
  useEffect(() => {
    if (!started) return
    const stop = setTimeout(() => latest.current(), INFLATE_MS)
    return () => clearTimeout(stop)
  }, [started])
  useTicks(
    () => true,
    () => {
      const r = run.current
      if (r.presses.length && !r.done) setMs(Math.floor(Math.min(INFLATE_MS, performance.now() - r.from) / 100) * 100)
    },
  )
  const at = Math.min(total - 1, view.balloon)
  const part = view.air / data.needs[at]!
  // Quale pompa tocca adesso.
  const turn = view.side === null ? null : view.side ? 0 : 1
  return (
    <Stage
      sky="#ffb3d4"
      sign={
        <>
          <Count>{secondsText(ms, over ? 2 : 1).replace(' s', '')}</Count> secondi
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
    >
      <Scene
        label={`Palloncino ${at + 1} di ${total}, pieno al ${Math.round(part * 100)}%`}
        back={(high) => (
          <Fair high={high} tents="#f792bf" ground="#d45f98" floor={52}>
            <Clouds
              color="#ffe0ee"
              at={[
                [13, 48, 0.9],
                [89, 40, 0.8],
                [93, 84, 0.7],
                [7, 92, 0.7],
              ]}
            />
          </Fair>
        )}
      >
        {(high) => {
          // Il palloncino sta fra le spie in alto e le pompe in basso.
          const middle = 32 + (high - 32 - 56) / 2
          const room = Math.min(1, (high - 32 - 58) / 74)
          return (
            <>
              <g transform="translate(50 26)">
                {data.needs.map((_, i) => (
                  <circle
                    key={i}
                    cx={(i - 1) * 11}
                    r="3.6"
                    fill={i < view.balloon ? MINT : i === view.balloon ? YELLOW : '#fff'}
                    stroke={INK}
                    strokeWidth="1.2"
                  />
                ))}
              </g>
              <g transform={`translate(50 ${middle + 4}) scale(${room})`}>
                {view.balloon < total && (
                  <g key={view.slips} className={view.slips ? css.shake : undefined}>
                    <Balloon size={sizeOf(at, part)} color={color} shape={shape} />
                  </g>
                )}
                {view.balloon > 0 && <Burst key={`bum${view.balloon}`} color={color} />}
              </g>
            </>
          )
        }}
      </Scene>
      <div className={css.pumps}>
        {SIDES.map((name, i) => (
          <button
            key={name}
            type="button"
            data-sound="none"
            aria-label={`Pompa di ${name}`}
            className={over || (turn !== null && turn !== i) ? css.rest : undefined}
            style={{ background: TINTS[i] }}
            disabled={over}
            onPointerDown={() => push(i as Side)}
          >
            <svg viewBox="0 0 60 60" aria-hidden="true">
              <Pump down={turn !== null && turn !== i} />
            </svg>
          </button>
        ))}
      </div>
    </Stage>
  )
}
const Pump = ({ down }: { down: boolean }) => (
  <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
    <path d="M41 44q9 0 9-9t8-9" fill="none" strokeWidth="6.4" />
    <path d="M41 44q9 0 9-9t8-9" fill="none" stroke="#fff4e0" strokeWidth="2.4" />
    <g transform={`translate(0 ${down ? 11 : 0})`}>
      <rect x="27.5" y="10" width="5" height="26" fill="#fff" />
      <rect x="14" y="5" width="32" height="9" rx="4.5" fill={YELLOW} />
      <path d="M19 8.4h12" stroke="#fff" strokeWidth="2" />
    </g>
    <rect x="19" y="29" width="22" height="22" rx="4" fill="#fff4e0" />
    <path d="M20.4 37h19.2M20.4 43h19.2" stroke={CORAL} strokeWidth="3" strokeLinecap="butt" />
    <rect x="12" y="48" width="36" height="8" rx="4" fill="#fff" />
  </g>
)

/** Quando è scoppiato ogni palloncino, uno sotto l'altro. */
function Last({ data, move, color, shape }: QuickLastProps<InflateData, InflateMove>) {
  const end = playInflate(data, move)
  const pops = end?.pops ?? []
  // La barra più lunga è quella del palloncino più lento.
  const long = Math.max(1, ...pops.map((popped, i) => popped - (pops[i - 1] ?? 0)))
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#ffb3d4' }}>
      {data.needs.map((need, i) => {
        const popped = pops[i]
        const from = pops[i - 1] ?? 0
        const wide = popped === undefined ? 0 : Math.max(4, (46 * (popped - from)) / long)
        return (
          <g key={i} transform={`translate(8 ${17 + i * 25})`}>
            <g transform="translate(8 0)">
              <Balloon size={12 + i * 3} color={popped === undefined ? '#ffffff' : color} shape={shape} />
            </g>
            {popped === undefined ? (
              <text x="26" y="4" fontSize="11" fontWeight="900" fill={INK}>
                {end && i === end.balloon ? `${Math.round((100 * end.air) / need)}%` : '–'}
              </text>
            ) : (
              <>
                <rect x="24" y="-5" width={wide} height="10" rx="5" fill={YELLOW} stroke={INK} strokeWidth="1.6" />
                <text x={28 + wide} y="4" fontSize="10.5" fontWeight="900" fill={INK}>
                  {secondsText(popped - from, 1)}
                </text>
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}

const Pumps = ({ on, size, pop }: { on: 0 | 1; size: number; pop?: boolean }) => (
  <>
    <rect width="100" height="100" fill="#ffb3d4" />
    <g transform="translate(50 34)">{pop ? <Burst color="#ff8270" still /> : <Balloon size={size} color="#ff8270" shape="tondo" />}</g>
    {TINTS.map((tint, i) => (
      <g key={tint} transform={`translate(${8 + i * 46} 64)`} opacity={on === i ? 1 : 0.55}>
        <rect width="38" height="30" rx="8" fill={tint} stroke={INK} strokeWidth="3" />
      </g>
    ))}
  </>
)
export const inflateClient = makeQuick({
  id: 'gonfia',
  rules: inflateRules,
  Play,
  Last,
  title: 'I tre palloncini',
  detail(data, move) {
    const end = playInflate(data, move)
    if (!end) return ''
    const done = end.balloon === data.needs.length ? '' : `${end.balloon} su ${data.needs.length}, `
    const slips = end.slips ? `${end.slips} ${end.slips === 1 ? 'errore' : 'errori'}` : 'nessun errore'
    return inflateTime(data, end) ? `${done}${slips}` : ''
  },
  guide: [
    {
      text: 'Prima una',
      art: (
        <>
          <Pumps on={0} size={26} />
          <Finger x={28} y={76} size={0.7} />
        </>
      ),
    },
    {
      text: 'Poi l’altra',
      art: (
        <>
          <Pumps on={1} size={42} />
          <Finger x={74} y={76} size={0.7} />
        </>
      ),
    },
    { text: 'Finché scoppia', art: <Pumps on={0} size={0} pop /> },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di tempo vince chi ha sbagliato di meno.',
})
