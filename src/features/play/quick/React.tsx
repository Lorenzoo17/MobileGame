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
import css from './Quick.module.css'

/** Un attimo in più prima della prima prova. */
const READY_MS = 900
type Face = 'dorme' | 'acceso' | 'ferma'

/** Il lampione della fiera: dorme al buio, e quando si accende apre gli occhi. */
const Lamp = ({ x, y, face, size = 1 }: { x: number; y: number; face: Face; size?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`} stroke={INK} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
    {face === 'acceso' && <circle r="42" fill="#fff" stroke="none" opacity=".35" />}
    <path d="M-5 30h10v80H-5z" fill="#7a2fb5" />
    <path d="M-15 28h30l-4 9h-22z" fill={YELLOW} />
    <circle r="30" fill={face === 'acceso' ? '#3ddc84' : face === 'ferma' ? CORAL : '#5a4a8c'} />
    <path d="M-9-31h18l-3-8H-6z" fill={YELLOW} />
    {face === 'acceso' ? (
      <g fill={INK} stroke="none">
        <circle cx="-10" cy="-4" r="4.6" />
        <circle cx="10" cy="-4" r="4.6" />
        <ellipse cx="0" cy="12" rx="6" ry="7.5" />
      </g>
    ) : (
      <path
        d={face === 'ferma' ? 'M-14-7l8 4M14-7l-8 4M-8 13q8-8 16 0' : 'M-15-3q5 5 10 0M5-3q5 5 10 0M-4 12h8'}
        fill="none"
        strokeWidth="3"
      />
    )}
  </g>
)

/** Le cinque prove: verdi quelle buone, rosse quelle anticipate. */
const Tries = ({ times, y }: { times: number[]; y: number }) =>
  Array.from({ length: TRIES }, (_, i) => {
    const time = times[i]
    return (
      <g key={i} transform={`translate(${14 + i * 18} ${y})`}>
        <circle r="7.6" fill={time === undefined ? '#a79fd0' : time === EARLY ? CORAL : MINT} stroke={INK} strokeWidth="1.4" />
        {time !== undefined && (
          <text y="1.6" fontSize="4.6" fontWeight="900" textAnchor="middle" fill={INK}>
            {time === EARLY ? 'presto' : secondsText(time, 3).slice(0, 5)}
          </text>
        )}
      </g>
    )
  })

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
      sky={phase === 'go' ? '#c6ee52' : '#33246f'}
      sign={
        <>
          Prova <Count>{Math.min(TRIES, shown.length + (phase === 'look' ? 0 : 1))}</Count> di {TRIES}
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
      onPointerDown={(event) => tap(event.timeStamp)}
    >
      <Scene
        label={text}
        back={(high) => (
          <Fair high={high} tents={phase === 'go' ? '#a9d63c' : '#46338a'} ground={phase === 'go' ? '#5fbf5a' : '#241a52'} floor={26} />
        )}
      >
        {(high) => (
          <>
            <Lamp x={50} y={high * 0.42} face={phase === 'go' ? 'acceso' : early ? 'ferma' : 'dorme'} />
            <text
              key={text}
              x="50"
              y={high - 31}
              className={css.call}
              fill={phase === 'go' ? INK : '#fff'}
              stroke={phase === 'go' ? 'none' : INK}
              strokeWidth="2.4"
              paintOrder="stroke"
            >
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
