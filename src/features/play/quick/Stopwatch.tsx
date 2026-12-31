import { useEffect, useRef, useState } from 'react'
import {
  MIN_STOP_MS,
  missOf,
  SHOW_MS,
  STOP_LOOK_MS,
  STOPS,
  stopwatchRules,
  WORST_MISS_MS,
  type StopwatchData,
  type StopwatchMove,
} from '../../../../shared/quick/stopwatch.ts'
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
  Stage,
  useKeys,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Clouds, mix } from './decor.tsx'
import css from './Quick.module.css'

const digits = (ms: number, count = 2) => secondsText(ms, count).replace(' s', '')
const signed = (off: number) => `${off < 0 ? '−' : '+'}${digits(Math.abs(off), 3)} s`
const colorOf = (off: number) => (Math.abs(off) < 150 ? MINT : Math.abs(off) < 600 ? YELLOW : '#ff8270')

/** Il cronometro, con il centro in (0, 0) e largo circa 76. */
const Watch = ({ children, fill = '#fff4e0' }: { children?: React.ReactNode; fill?: string }) => (
  <g stroke={INK} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
    <rect x="-6" y="-50" width="12" height="12" rx="2" fill={YELLOW} />
    <path d="M-2-46v6M2-46v6" strokeWidth="1.2" />
    <rect x="-11" y="-56" width="22" height="8.4" rx="4" fill={CORAL} />
    <path d="M-7-53.4H3" stroke="#fff" strokeWidth="1.8" opacity=".65" />
    {[1, -1].map((s) => (
      <g key={s} transform={`scale(${s} 1)`}>
        <path d="M24-33l6-7 6 6-6 7z" fill={YELLOW} />
        <path d="M29.6-41.6l8 8" stroke={INK} strokeWidth="4.6" />
        <path d="M29.6-41.6l8 8" stroke={CORAL} strokeWidth="1.8" />
      </g>
    ))}
    <circle r="38" fill={CORAL} />
    <path d="M36.4 0A36.4 36.4 0 0 1-24 27.4 32.6 32.6 0 0 0 32.6 0z" fill={INK} opacity=".18" stroke="none" />
    <path d="M-34.6-7A35.4 35.4 0 0 1-9-34.2" fill="none" stroke="#fff" strokeWidth="2.6" opacity=".7" />
    <path d="M-35.4-.6v.2" stroke="#fff" strokeWidth="2.6" opacity=".7" />
    <circle r="31.6" fill={YELLOW} />
    <circle r="29.2" fill={fill} strokeWidth="1.2" />
    <circle r="19.4" fill="none" stroke={mix(fill, INK, 12)} strokeWidth=".9" />
    <g strokeWidth=".7" opacity=".55">
      {Array.from({ length: 60 }, (_, i) => (i % 5 ? <path key={i} d="M0-27.4V-26" transform={`rotate(${i * 6})`} /> : null))}
    </g>
    <g strokeWidth="2">
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={`M0-27V${i % 3 ? -25 : -22.8}`} stroke={i % 3 ? INK : CORAL} transform={`rotate(${i * 30})`} />
      ))}
    </g>
    {children}
    {/* Il riflesso del vetro. */}
    <path d="M-25-8.6A26.4 26.4 0 0 1-4-26Q-17-15-19.4-3z" fill="#fff" stroke="none" opacity=".5" />
  </g>
)

type Phase = 'pronti' | 'corre' | 'visto'
/** Il traguardo a scacchi, davanti alle tende. */
const Finish = ({ y }: { y: number }) => (
  <g>
    <rect x="-1" y={y} width="102" height="8" fill="#fff4e0" stroke={INK} strokeWidth=".9" />
    <path d={Array.from({ length: 26 }, (_, i) => `M${i * 4} ${y + (i % 2) * 4}h4v4h-4z`).join('')} fill={INK} opacity=".85" />
  </g>
)
function Play({ data, save, finish, error }: QuickPlayProps<StopwatchData, StopwatchMove>) {
  const [stops, setStops] = useState<number[]>([])
  const [phase, setPhase] = useState<Phase>('pronti')
  const [hidden, setHidden] = useState(false)
  const from = useRef(0)
  const face = useRef<SVGTextElement>(null)
  const hand = useRef<SVGGElement>(null)
  const n = Math.min(STOPS - 1, phase === 'visto' ? stops.length - 1 : stops.length)
  const target = data.targets[n]!
  const over = stops.length === STOPS

  const stop = () => {
    const ms = Math.min(target + WORST_MISS_MS, Math.round(performance.now() - from.current))
    if (ms < MIN_STOP_MS) return
    const next = [...stops, ms]
    const miss = missOf(target, ms)
    setStops(next)
    setPhase('visto')
    save({ stops: next })
    play(miss < 600 ? 'quick.good' : 'quick.bad', { n: Math.max(0, 9 - Math.floor(miss / 60)) })
    if (next.length === STOPS) return finish({ stops: next })
    setTimeout(() => {
      setHidden(false)
      setPhase('pronti')
    }, STOP_LOOK_MS)
  }
  const push = () => {
    if (over || phase === 'visto') return
    if (phase === 'corre') return stop()
    from.current = performance.now()
    setPhase('corre')
    play('quick.start')
  }
  useKeys({ ' ': push })
  const latest = useRef(stop)
  latest.current = stop
  useEffect(() => {
    if (phase !== 'corre') return
    const hide = setTimeout(() => setHidden(true), SHOW_MS)
    const end = setTimeout(() => latest.current(), target + WORST_MISS_MS)
    return () => [hide, end].forEach(clearTimeout)
  }, [phase, target])
  useTicks(
    () => true,
    () => {
      if (phase !== 'corre' || hidden) return
      const ms = Math.min(SHOW_MS, performance.now() - from.current)
      if (face.current) face.current.textContent = digits(ms)
      hand.current?.setAttribute('transform', `rotate(${(ms * 360) / 5_000})`)
    },
  )
  const seen = phase === 'visto' ? stops[n]! : null
  return (
    <Stage
      sky="#12807a"
      sign={
        <>
          Prova <Count>{n + 1}</Count> di {STOPS}
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
    >
      <Scene
        label={`Ferma il cronometro a ${digits(target, 1)} secondi`}
        back={(high) => (
          <>
            <Fair high={high} tents="#1d918a" ground="#0a5f5b" floor={34} flowers={false}>
              <Clouds
                color="#2f9d96"
                at={[
                  [10, 60, 0.7],
                  [92, 54, 0.8],
                ]}
              />
            </Fair>
            <Finish y={high - 33} />
            <rect x="6" y="28.4" width="88" height="17" rx="6" fill="#0a5f5b" stroke={INK} strokeWidth="1.4" />
            <path d="M12 30.6H88" stroke="#fff" strokeWidth=".9" strokeLinecap="round" opacity=".25" />
          </>
        )}
      >
        {(high) => {
          // Il cronometro più grande che sta fra il cartello e il bottone.
          const size = Math.min(1.12, (high - 104) / 84)
          const middle = 46 + (high - 46 - 38) / 2
          return (
            <>
              <text x="50" y="40" className={css.goal} fill="#fff">
                Ferma a <tspan fill={YELLOW}>{digits(target, 1)}</tspan> secondi
              </text>
              <g transform={`translate(50 ${middle + 7 * size}) scale(${size})`}>
                <Watch>
                  {phase !== 'visto' && !hidden && (
                    <g ref={hand}>
                      <path d="M0-14V-25" stroke={CORAL} strokeWidth="3" strokeLinecap="round" />
                    </g>
                  )}
                  <g stroke="none" textAnchor="middle" fontWeight="900">
                    {seen !== null ? (
                      <>
                        <text y="1" fontSize="17" fill={INK} className={css.digits}>
                          {digits(seen)}
                        </text>
                        <text
                          y="15"
                          fontSize="10"
                          fill={colorOf(seen - target)}
                          stroke={INK}
                          strokeWidth="2.6"
                          strokeLinejoin="round"
                          paintOrder="stroke"
                        >
                          {signed(seen - target)}
                        </text>
                      </>
                    ) : hidden ? (
                      <text y="9" fontSize="26" fill="#a79fd0">
                        ?
                      </text>
                    ) : (
                      <text ref={face} y="6" fontSize="17" fill={INK} className={css.digits}>
                        0,00
                      </text>
                    )}
                  </g>
                </Watch>
              </g>
            </>
          )
        }}
      </Scene>
      <button
        type="button"
        className={`${css.done} ${css.push} ${phase === 'corre' ? css.stop : ''}`}
        data-sound="none"
        disabled={phase === 'visto'}
        onPointerDown={push}
      >
        {phase === 'corre' ? 'Ferma!' : 'Via!'}
      </button>
    </Stage>
  )
}

/** Tre righe: il tempo giusto in mezzo, e dove ci si è fermati. */
function Last({ data, move, color }: QuickLastProps<StopwatchData, StopwatchMove>) {
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#12807a' }}>
      {data.targets.map((target, i) => {
        const stop = move.stops[i]
        const off = stop === undefined ? null : stop - target
        const x = off === null ? 0 : Math.sign(off) * Math.sqrt(missOf(target, stop!) / WORST_MISS_MS) * 50
        return (
          <g key={i} transform={`translate(60 ${19 + i * 25})`}>
            <path d="M-52 0H52" stroke="#0a5f5b" strokeWidth="5" strokeLinecap="round" />
            {off !== null && <path d={`M0 0H${x}`} stroke={color} strokeWidth="5" strokeLinecap="round" />}
            <path d="M0-7V7" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
            {off !== null && <circle cx={x} r="4.6" fill={color} stroke={INK} strokeWidth="1.8" />}
            <text y="-8" x={x > 0 ? -26 : 26} fontSize="9" fontWeight="900" textAnchor="middle" fill="#fff">
              {off === null ? '–' : signed(off)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const Face = ({ text, turn, fill }: { text: string; turn?: number; fill?: string }) => (
  <>
    <rect width="100" height="100" fill="#12807a" />
    <g transform="translate(50 57) scale(.95)">
      <Watch>
        {turn !== undefined && <path d="M0-14V-25" stroke={CORAL} strokeWidth="4" strokeLinecap="round" transform={`rotate(${turn})`} />}
        <text y="7" fontSize="19" fontWeight="900" textAnchor="middle" fill={fill ?? INK} stroke="none">
          {text}
        </text>
      </Watch>
    </g>
  </>
)
export const stopwatchClient = makeQuick({
  id: 'cronometro',
  rules: stopwatchRules,
  Play,
  Last,
  title: 'Prima o dopo?',
  detail: (data, { stops }) =>
    stops.length ? `migliore ${secondsText(Math.min(...stops.map((stop, i) => missOf(data.targets[i]!, stop))), 3)}` : '',
  guide: [
    { text: 'Parte', art: <Face text="0,80" turn={58} /> },
    { text: 'Sparisce: conta', art: <Face text="?" fill="#a79fd0" /> },
    {
      text: 'Fermalo a 5',
      art: (
        <>
          <Face text="5,00" />
          <Finger x={70} y={66} size={0.8} />
        </>
      ),
    },
  ],
  retry: 'Riprova con altri tempi',
  tiebreak: 'A parità di errore vince chi ha la prova migliore.',
})
