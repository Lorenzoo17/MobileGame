import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import {
  EARLY,
  HUMAN_MS,
  LOOK_MS,
  reactRules,
  SLOW_MS,
  timeOf,
  TRIES,
  type ReactData,
  type ReactMove,
} from '../../../../shared/quick/react.ts'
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
import { Clouds, mix, Moon, NIGHT_SKY, Stars, Sun } from './decor.tsx'
import css from './Quick.module.css'

/** Un attimo in più prima della prima prova. */
const READY_MS = 900
type Face = 'dorme' | 'acceso' | 'ferma'

/** Il lampione della fiera: dorme al buio, e quando si accende apre gli occhi. */
const Lamp = ({ x, y, face, size = 1, post = 80 }: { x: number; y: number; face: Face; size?: number; post?: number }) => {
  const color = face === 'acceso' ? '#3ddc84' : face === 'ferma' ? CORAL : '#5a4a8c'
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`} stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
      {face === 'acceso' && (
        <g stroke="none" fill="#fff">
          <circle r="44" opacity=".3" />
          <circle r="37" opacity=".35" />
          {Array.from({ length: 12 }, (_, i) => (
            <path key={i} d="M-3-40L0-49 3-40z" transform={`rotate(${i * 30 + 15})`} opacity=".9" />
          ))}
        </g>
      )}
      {/* Il palo, con gli anelli e il piede. */}
      <path d={`M-5 30h10v${post}H-5z`} fill="#7a2fb5" />
      <path d={`M-2.6 40v${post - 14}`} stroke="#b57be0" strokeWidth="1.8" fill="none" />
      <path d={`M-7 48H7v5H-7zM-7 ${24 + post}H7l5 7h-24z`} fill={YELLOW} />
      <path d="M-5 44q-13-1-13 7 0 5 5 4M5 44q13-1 13 7 0 5-5 4" fill="none" stroke={INK} strokeWidth="4.4" />
      <path d="M-5 44q-13-1-13 7 0 5 5 4M5 44q13-1 13 7 0 5-5 4" fill="none" stroke={YELLOW} strokeWidth="1.8" />
      <circle r="30" fill={color} />
      <path d="M-26 9A27.6 27.6 0 0 0 27.6 0Q22 18 4 20-14 21-26 9z" fill={INK} opacity=".16" stroke="none" />
      <path d="M-22-9Q-18-21-7-23.4" fill="none" stroke="#fff" strokeWidth="4" opacity={face === 'dorme' ? 0.3 : 0.75} />
      <circle cx="-23" cy="-1.6" r="1.9" fill="#fff" stroke="none" opacity={face === 'dorme' ? 0.3 : 0.75} />
      <path d="M-15 28h30l-4 9h-22z" fill={YELLOW} />
      <path d="M-11 31.4H11" stroke="#fff3b8" strokeWidth="1.8" />
      <path d="M-13-29h26l-4.6-9H-8.4z" fill={YELLOW} />
      <path d="M-8.6-32H4" stroke="#fff3b8" strokeWidth="1.8" />
      <circle cy="-41" r="3.4" fill={CORAL} />
      {face === 'acceso' ? (
        <>
          <g fill={INK} stroke="none">
            <circle cx="-10" cy="-4" r="4.6" />
            <circle cx="10" cy="-4" r="4.6" />
            <ellipse cx="0" cy="12" rx="6" ry="7.5" />
          </g>
          <ellipse cy="15.6" rx="3.6" ry="3" fill={CORAL} stroke="none" />
          <g fill="#fff" stroke="none">
            <circle cx="-8.6" cy="-5.6" r="1.5" />
            <circle cx="11.4" cy="-5.6" r="1.5" />
          </g>
          <path d="M-15-13q4-4 8-2M15-13q-4-4-8-2" fill="none" />
        </>
      ) : (
        <path
          d={face === 'ferma' ? 'M-14-7l8 4M14-7l-8 4M-8 13q8-8 16 0' : 'M-15-3q5 5 10 0M5-3q5 5 10 0M-4 12h8'}
          fill="none"
          strokeWidth="3"
        />
      )}
      {face !== 'dorme' && (
        <g fill="#fff" stroke="none" opacity=".35">
          <ellipse cx="-18" cy="6" rx="4" ry="2.6" />
          <ellipse cx="18" cy="6" rx="4" ry="2.6" />
        </g>
      )}
      {face === 'dorme' && (
        <g fill="none" stroke="#cfc4ff" strokeWidth="2">
          <path d="M23-29h6l-6 6h6" />
          <path d="M33-39h4.4l-4.4 4.6h4.4" strokeWidth="1.6" />
        </g>
      )}
    </g>
  )
}

/** Le cinque prove: verdi quelle buone, rosse quelle anticipate. */
const Tries = ({ times, y }: { times: number[]; y: number }) => (
  <g transform={`translate(0 ${y})`}>
    <rect x="2.6" y="-10.6" width="94.8" height="21.2" rx="7" fill="#7a4a86" stroke={INK} strokeWidth="1.4" />
    <path d="M9-8.4H91" stroke="#fff" strokeWidth="1" strokeLinecap="round" opacity=".25" />
    {Array.from({ length: TRIES }, (_, i) => {
      const time = times[i]
      const fill = time === undefined ? '#a79fd0' : time === EARLY ? CORAL : MINT
      return (
        <g key={i} transform={`translate(${14 + i * 18} 0)`}>
          <circle r="7.9" fill={mix(fill, INK, 34)} stroke={INK} strokeWidth="1.2" />
          <circle r="6.7" fill={fill} />
          <path d="M-5-2.2Q-4-5-1-5.6" fill="none" stroke="#fff" strokeWidth="1.1" strokeLinecap="round" opacity=".75" />
          {time !== undefined && (
            <text y="1.6" fontSize="4.6" fontWeight="900" textAnchor="middle" fill={INK}>
              {time === EARLY ? 'presto' : secondsText(time, 3).slice(0, 5)}
            </text>
          )}
        </g>
      )
    })}
  </g>
)
/** Di notte si aspetta; il giorno sta già disegnato sotto, così quando scatta il verde basta scoprirlo. */
const NightView = (high: number) => (
  <Fair high={high} tents="#46338a" ground="#2c2063" floor={26}>
    <Stars at={NIGHT_SKY} />
    <Moon x={89} y={29} r={6} />
  </Fair>
)
const DayView = (high: number) => (
  <>
    <rect width="100" height={high} fill="#c6ee52" />
    <Fair high={high} tents="#a9d63c" ground="#5fbf5a" floor={26}>
      <Sun x={84} y={36} />
      <Clouds
        at={[
          [15, 38, 0.8],
          [92, 66, 0.7],
          [7, 82, 0.6],
        ]}
      />
    </Fair>
  </>
)

function Play({ data, save, finish, error }: QuickPlayProps<ReactData, ReactMove>) {
  const times = useRef<number[]>([])
  const [shown, setShown] = useState<number[]>([])
  const [phase, setPhase] = useState<'wait' | 'go' | 'look'>('wait')
  /** Quando è cominciata questa parte della prova. */
  const since = useRef(performance.now() + READY_MS)
  const phaseNow = useRef(phase)
  const enter = (next: typeof phase, at: number) => {
    phaseNow.current = next
    since.current = at
    flushSync(() => setPhase(next))
  }
  const note = (time: number) => {
    times.current.push(time)
    setShown([...times.current])
    save({ times: [...times.current] })
    play(time === EARLY || time === SLOW_MS ? 'quick.bad' : 'quick.good', { n: Math.max(0, Math.round((420 - time) / 40)) })
    enter('look', performance.now())
    if (times.current.length === TRIES) finish({ times: [...times.current] })
  }
  const tap = (at: number) => {
    if (phaseNow.current === 'look' || times.current.length >= TRIES) return
    if (phaseNow.current === 'wait') return note(EARLY)
    const time = Math.round(at - since.current)
    note(time < HUMAN_MS ? EARLY : Math.min(SLOW_MS, time))
  }
  useKeys({ ' ': () => tap(performance.now()) })
  useTicks(
    () => true,
    () => {
      const n = times.current.length
      const now = performance.now()
      if (n === TRIES) return
      if (phaseNow.current === 'look' && now - since.current > LOOK_MS) enter('wait', now)
      else if (phaseNow.current === 'wait' && now - since.current >= data.waits[n]!) {
        // Il tempo parte da quando la luce si vede.
        enter('go', performance.now())
        play('quick.light')
      } else if (phaseNow.current === 'go' && now - since.current >= SLOW_MS) note(SLOW_MS)
    },
  )
  const last = shown.at(-1)
  const early = phase === 'look' && last === EARLY
  const text = phase === 'go' ? 'TOCCA!' : phase === 'wait' ? 'Aspetta…' : early ? 'Troppo presto!' : secondsText(timeOf(last!), 3)
  const over = shown.length === TRIES
  return (
    <Stage
      sky="#33246f"
      sign={
        <>
          Prova <Count>{Math.min(TRIES, shown.length + (phase === 'look' ? 0 : 1))}</Count> di {TRIES}
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
      onPointerDown={(event) => tap(event.timeStamp)}
    >
      <Scene label="" back={NightView} />
      <div className={css.day} style={{ opacity: phase === 'go' ? 1 : 0 }}>
        <Scene label="" back={DayView} />
      </div>
      <Scene label={text}>
        {(high) => (
          <>
            <Lamp x={50} y={high * 0.42} face={phase === 'go' ? 'acceso' : early ? 'ferma' : 'dorme'} post={high * 0.58 - 50} />
            <text key={text} x="50" y={high - 30} className={css.call} fill="#fff" stroke={INK} strokeWidth="2.4" paintOrder="stroke">
              {text}
            </text>
            <Tries times={shown} y={high - 14} />
          </>
        )}
      </Scene>
    </Stage>
  )
}

function Last({ move }: QuickLastProps<ReactData, ReactMove>) {
  const best = Math.min(...move.times.map(timeOf))
  return (
    <svg viewBox="0 0 100 72" style={{ background: '#33246f' }}>
      {Array.from({ length: TRIES }, (_, i) => {
        const time = timeOf(move.times[i] ?? SLOW_MS)
        const early = (move.times[i] ?? EARLY) === EARLY
        const long = (Math.min(time, 700) / 700) * 62
        return (
          <g key={i} transform={`translate(4 ${7 + i * 12})`}>
            <rect width={long} height="9" rx="3" fill={early ? CORAL : time === best ? YELLOW : MINT} />
            <text x={long + 2.5} y="7" fontSize="7" fontWeight="900" fill="#fff">
              {early ? 'presto' : secondsText(time, 3).slice(0, 5)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const Night = <rect width="100" height="100" fill="#33246f" />
export const reactClient = makeQuick({
  id: 'riflessi',
  rules: reactRules,
  Play,
  Last,
  title: 'Le cinque prove',
  detail: (_data, { times }) => (times.length ? `la più svelta ${secondsText(Math.min(...times.map(timeOf)), 3)}` : ''),
  guide: [
    {
      text: 'Aspetta',
      art: (
        <>
          {Night}
          <Lamp x={50} y={50} face="dorme" />
        </>
      ),
    },
    {
      text: 'Verde: tocca!',
      art: (
        <>
          <rect width="100" height="100" fill="#c6ee52" />
          <Lamp x={50} y={50} face="acceso" />
          <Finger x={76} y={60} />
        </>
      ),
    },
    {
      text: 'Non anticipare',
      art: (
        <>
          {Night}
          <Lamp x={50} y={50} face="ferma" />
        </>
      ),
    },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di media vince chi ha la prova più svelta.',
})
