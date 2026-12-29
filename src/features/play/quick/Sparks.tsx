import { useRef, useState } from 'react'
import {
  ARRIVALS,
  beginSparks,
  CALM,
  flightOf,
  flipPole,
  playSparks,
  poleOf,
  SPARK_TICKS,
  sparksRules,
  spiky,
  stepSparks,
  type Pole,
  type SparksData,
  type SparksMove,
} from '../../../../shared/quick/sparks.ts'
import { play } from '../../../audio/engine.ts'
import {
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  Stage,
  useKeys,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'

/** Il rosso con il più, il blu con il meno: si distinguono anche senza colori. */
const TINTS = ['#ff4d5e', '#2f8bff'] as const
const LIGHTS = ['#ffa9b0', '#a5cfff'] as const
/** Per quanti scatti si guarda la scintilla dopo che è arrivata. */
const PULL_TICKS = 8
const AWAY_TICKS = 40

const mouthOf = (high: number) => high * 0.43
const magnetOf = (high: number) => high - 23
/** Le punte del magnete, dove arrivano le scintille. */
const TIPS = 14

const spikes = Array.from({ length: 20 }, (_, i) => {
  const [a, r] = [(i * Math.PI) / 10, i % 2 ? 6 : 9.6]
  return `${(Math.cos(a) * r).toFixed(1)} ${(Math.sin(a) * r).toFixed(1)}`
}).join('L')
const Sign = ({ pole }: { pole: Pole }) => (
  <path d={pole ? 'M-2.8 0h5.6' : 'M-2.8 0h5.6M0-2.8v5.6'} stroke="#fff" strokeWidth="1.9" strokeLinecap="round" />
)
/** Una scintilla, larga circa 14: quella buona brilla, quella cattiva ha le spine. */
function Spark({ spark }: { spark: number }) {
  const pole = poleOf(spark)
  if (spiky(spark))
    return (
      <g strokeLinejoin="round" strokeLinecap="round">
        <path d={`M${spikes}z`} fill="#2a2350" stroke={INK} strokeWidth="1" />
        <circle r="5.7" fill={TINTS[pole]} />
        <Sign pole={pole} />
        <path d="M-4.4-4.6l2.8 1.4M4.4-4.6l-2.8 1.4" stroke={INK} strokeWidth="1.3" />
      </g>
    )
  return (
    <g>
      <path d="M0-10.4L2-6-2-6zM0 10.4L2 6-2 6zM-10.4 0L-6 2-6-2zM10.4 0L6 2 6-2z" fill={LIGHTS[pole]} />
      <circle r="7" fill={TINTS[pole]} stroke="#fff" strokeWidth="1.5" />
      <Sign pole={pole} />
    </g>
  )
}
/** Il magnete a ferro di cavallo, con le punte in su: largo 38, il centro della curva sta in (0, 0). */
function Magnet({ pole }: { pole: Pole }) {
  return (
    <g strokeLinejoin="round" stroke={INK} strokeWidth="1.5">
      <path d="M-19-12V1A19 19 0 0 0 19 1V-12H8V1A8 8 0 0 1-8 1V-12z" fill={TINTS[pole]} />
      <path d="M-19-6V-14H-8V-6zM8-6V-14H19V-6z" fill="#e6ebf5" />
      <path d="M-15.6 2.4A15.6 15.6 0 0 0-9 13.6" fill="none" stroke={LIGHTS[pole]} strokeWidth="1.8" strokeLinecap="round" />
      <g transform="translate(0 14.4) scale(1.15)">
        <Sign pole={pole} />
      </g>
    </g>
  )
}
/** Le onde fra le punte: del colore che il magnete attira. */
const Waves = ({ pole }: { pole: Pole }) => (
  <g fill="none" stroke={LIGHTS[pole]} strokeWidth="1.7" strokeLinecap="round">
    <path d="M-10-18q10-7 20 0" />
    <path d="M-14-22.5q14-9 28 0" opacity=".65" />
    <path d="M-18-27q18-11 36 0" opacity=".35" />
  </g>
)

/** La macchina delle scintille: due bobine, due occhi, e la bocca al centro dello schermo. */
function Machine({ high }: { high: number }) {
  const y = mouthOf(high)
  return (
    <g transform={`translate(50 ${y})`} stroke={INK} strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round">
      <path d={`M-50-6H-26M50-6H26M-50 2H-26M50 2H26`} stroke={INK} strokeWidth="5.6" />
      <path d={`M-50-6H-26M50-6H26M-50 2H-26M50 2H26`} stroke="#ffb03b" strokeWidth="3" />
      {[-1, 1].map((side) => (
        <g key={side} transform={`translate(${side * 37} 0)`}>
          <path d="M-6 12V-16h12v28z" fill="#ff8a3d" />
          {[-13, -8, -3, 2, 7].map((at) => (
            <path key={at} d={`M-7.4 ${at + 1}q7.4 3.4 14.8-1`} fill="none" stroke={INK} strokeWidth="3" />
          ))}
          {[-13, -8, -3, 2, 7].map((at) => (
            <path key={at} d={`M-7.2 ${at + 1}q7.2 3.4 14.4-1`} fill="none" stroke={YELLOW} strokeWidth="1.5" />
          ))}
          <circle cy="-20" r="4.6" fill={side < 0 ? TINTS[0] : TINTS[1]} />
        </g>
      ))}
      <path d="M-26 14V-22Q-26-35 0-35T26-22V14Q26 18 22 18H-22Q-26 18-26 14z" fill="#8a4fd0" />
      <path d="M-22-24Q-20-31-6-31.6" fill="none" stroke="#b98bf0" strokeWidth="2.2" />
      <path d="M0-35v-5" />
      <circle cy="-42" r="3" fill={YELLOW} />
      {/* Gli occhi guardano in giù, verso le scintille. */}
      {[-10, 10].map((x) => (
        <g key={x}>
          <circle cx={x} cy="-20" r="7.4" fill="#fff" />
          <circle cx={x} cy="-16.6" r="3.2" fill={INK} stroke="none" />
          <circle cx={x + 1.2} cy="-17.8" r="1" fill="#fff" stroke="none" />
        </g>
      ))}
      {[-22, 22].flatMap((x) => [-24, 13].map((at) => <circle key={`${x}${at}`} cx={x} cy={at} r="1.4" fill={YELLOW} strokeWidth=".7" />))}
      <circle r="12.6" fill="#ffb03b" />
      <circle r="9.4" fill="#1a0f3c" />
    </g>
  )
}

function Play({ data, save, finish, error }: QuickPlayProps<SparksData, SparksMove>) {
  const [w] = useState(beginSparks)
  const run = useRef({ last: 0, flips: [] as number[], done: new Map<number, { at: number; right: boolean }>(), wild: 0 })
  const [pole, setPole] = useState<Pole>(0)
  const [count, setCount] = useState(0)
  const [flying, setFlying] = useState<number[]>([])
  const [warn, setWarn] = useState(false)
  const [touched, setTouched] = useState(false)
  const [over, setOver] = useState<string | null>(null)
  const sparks = useRef(new Map<number, SVGGElement>())
  const magnet = useRef<SVGGElement>(null)
  const waves = useRef<SVGGElement>(null)
  const mouth = useRef<SVGCircleElement>(null)
  const tall = useRef(170)

  const flip = () => {
    if (!flipPole(w)) return
    const r = run.current
    r.flips.push(w.tick - r.last)
    r.last = w.tick
    save({ flips: [...r.flips] })
    setPole(w.pole)
    setTouched(true)
    play('quick.flip', { n: w.pole })
  }
  useKeys({ ' ': flip })
  useTicks(
    () => {
      const r = run.current
      if (w.over) {
        // La scintilla dell'errore finisce il suo volo.
        r.wild++
        return false
      }
      const n = w.next
      const what = stepSparks(data, w)
      if (what) {
        const right = what === 'giusta'
        const spark = data.sparks[n]!
        r.done.set(n, { at: w.tick, right })
        setCount(w.next)
        if (right) play(spiky(spark) ? 'quick.repel' : 'quick.zap', { n: Math.floor(n / 6) })
        else play(spiky(spark) ? 'quick.burst' : 'quick.clang')
      }
      if (n === CALM - 1 && what) setWarn(true)
      if (n === CALM + 1 && what) setWarn(false)
      const alive: number[] = []
      for (let i = Math.max(0, w.next - 4); i < data.sparks.length && ARRIVALS[i]! - flightOf(i) <= w.tick; i++) {
        const done = r.done.get(i)
        if (!done || w.tick - done.at < AWAY_TICKS) alive.push(i)
      }
      setFlying((all) => (all.length === alive.length && all.every((one, i) => one === alive[i]) ? all : alive))
      if (w.over) {
        const lost = what === 'sbagliata'
        setOver(lost ? (spiky(data.sparks[n]!) ? 'Aveva le spine!' : 'Era buona!') : 'Tempo!')
        play(lost ? 'game.over' : 'game.win', { after: 300 })
        finish({ flips: [...r.flips] })
      }
      return !w.over
    },
    (part) => {
      const r = run.current
      const high = tall.current
      const [from, to] = [mouthOf(high) + 2, magnetOf(high) - TIPS - 6]
      const t = w.tick + part + r.wild
      const since = w.tick + part - w.flipped
      const turn = Math.min(1, since / 7)
      setAt(
        magnet.current,
        `translate(50 ${magnetOf(high)}) scale(${turn < 1 ? 0.55 + 0.45 * turn : 1} ${1 + Math.sin(turn * Math.PI) * 0.12})`,
      )
      setAt(waves.current, `translate(50 ${magnetOf(high) + Math.sin(t / 9) * 1.2}) scale(${1 + Math.sin(t / 9) * 0.05})`)
      for (const [n, node] of sparks.current) {
        const flight = flightOf(n)
        const side = (((n * 37) % 7) - 3) / 3 || 0.4
        const done = r.done.get(n)
        if (!done) {
          const p = Math.min(1, Math.max(0, (t - ARRIVALS[n]! + flight) / flight))
          const q = 1 - p
          const x = 50 + 2 * q * p * side * 44
          const y = q * q * from + 2 * q * p * (from + (to - from) * 0.42) + p * p * to
          setAt(node, `translate(${x} ${y}) scale(${Math.min(1, 0.35 + p * 5)}) rotate(${side * q * 50})`)
          continue
        }
        const spent = t - done.at
        // Attirata: se la mangia il magnete. Respinta: vola via di lato.
        const drawn = spiky(data.sparks[n]!) !== done.right
        if (drawn) {
          const p = Math.min(1, spent / PULL_TICKS)
          setAt(node, `translate(50 ${to + (TIPS + 2) * p}) scale(${Math.max(0, 1 - p * (done.right ? 1 : 0.2))})`)
        } else {
          const p = spent / AWAY_TICKS
          const way = side < 0 ? -1 : 1
          setAt(node, `translate(${50 + way * 78 * p} ${to - 46 * p + 62 * p * p}) rotate(${way * 520 * p})`)
        }
      }
      // La bocca si accende del colore della prossima.
      const next = data.sparks.findIndex((_, n) => ARRIVALS[n]! - flightOf(n) > t)
      const wait = next < 0 ? 99 : ARRIVALS[next]! - flightOf(next) - t
      const node = mouth.current
      if (!node || next < 0) return
      node.setAttribute('fill', TINTS[poleOf(data.sparks[next]!)])
      node.setAttribute('r', String(Math.max(0, 7.6 * (1 - wait / 26))))
    },
  )
  return (
    <Stage
      sky="#33208a"
      sign={
        <>
          <Count>{count}</Count> {count === 1 ? 'scintilla' : 'scintille'}
        </>
      }
      hint={warn ? 'Ha le spine: respingila!' : touched ? null : 'Tocca per cambiare colore'}
      hintTop="66px"
      over={over}
      error={error}
      onPointerDown={flip}
    >
      <Scene
        label="Il magnete e le scintille che escono dalla macchina"
        back={(high) => (
          <>
            <Fair high={high} tents="#46309f" ground="#241663" floor={30} />
            <path d={`M50 ${mouthOf(high)}L6 ${high}H94z`} fill="#fff" opacity=".06" />
            <Machine high={high} />
          </>
        )}
      >
        {(high) => {
          tall.current = high
          return (
            <>
              <circle ref={mouth} cx="50" cy={mouthOf(high)} r="0" />
              <g ref={waves} transform={`translate(50 ${magnetOf(high)})`}>
                <Waves pole={pole} />
              </g>
              <g ref={magnet} transform={`translate(50 ${magnetOf(high)})`}>
                <Magnet pole={pole} />
              </g>
              {[...flying].reverse().map((n) => (
                <g
                  key={n}
                  ref={(node) => void (node ? sparks.current.set(n, node) : sparks.current.delete(n))}
                  transform="translate(-60 0)"
                >
                  <Spark spark={data.sparks[n]!} />
                </g>
              ))}
            </>
          )
        }}
      </Scene>
    </Stage>
  )
}

/** Il magnete com'era alla fine, e le ultime scintille: quella con la croce ha chiuso la partita. */
function Last({ data, move }: QuickLastProps<SparksData, SparksMove>) {
  const end = playSparks(data, move) ?? beginSparks()
  const lost = end.tick < SPARK_TICKS
  const first = Math.max(0, end.next - (lost ? 4 : 5))
  const shown = data.sparks.slice(first, end.next + (lost ? 1 : 0))
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#33208a' }}>
      <g transform="translate(60 56)">
        <Waves pole={end.pole} />
        <Magnet pole={end.pole} />
      </g>
      {shown.map((spark, i) => (
        <g key={i} transform={`translate(${60 + (i - (shown.length - 1) / 2) * 22} 15) scale(.9)`}>
          <Spark spark={spark} />
          {lost && i === shown.length - 1 ? (
            <path d="M-9-9L9 9M9-9L-9 9" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
          ) : (
            <path
              d="M-3 13.4l2.4 2.4 4.4-4.6"
              fill="none"
              stroke="#4be0b0"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
        </g>
      ))}
    </svg>
  )
}

const Lab = ({ pole, spark, children }: { pole: Pole; spark: number; children?: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#33208a" />
    <g transform="translate(50 70) scale(1.4)">
      <Waves pole={pole} />
      <Magnet pole={pole} />
    </g>
    <g transform="translate(50 21) scale(1.6)">
      <Spark spark={spark} />
    </g>
    {children}
  </>
)
export const sparksClient = makeQuick({
  id: 'polarita',
  rules: sparksRules,
  Play,
  Last,
  title: 'Le ultime scintille',
  detail(data, move) {
    const end = playSparks(data, move)
    if (!end) return ''
    const bad = data.sparks.slice(0, end.next).filter(spiky).length
    return `${end.next - bad} attirate, ${bad} ${bad === 1 ? 'respinta' : 'respinte'}`
  },
  guide: [
    {
      text: 'Tocca: cambia',
      art: (
        <>
          <rect width="100" height="100" fill="#33208a" />
          <g transform="translate(32 34) scale(1.3)">
            <Magnet pole={0} />
          </g>
          <g transform="translate(66 74) scale(1.3)">
            <Magnet pole={1} />
          </g>
          <path
            d="M66 20q16 4 14 22m-5-5l5 6 5-6"
            fill="none"
            stroke={YELLOW}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Finger x={24} y={70} size={0.8} />
        </>
      ),
    },
    {
      text: 'Buona: attirala',
      art: (
        <Lab pole={0} spark={0}>
          <path d="M78 12v18m-6-6l6 7 6-7" fill="none" stroke={YELLOW} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </Lab>
      ),
    },
    {
      text: 'Spine: respingi',
      art: (
        <Lab pole={1} spark={2}>
          <path d="M72 28l16-14m-9-1l10 0 0 9" fill="none" stroke={YELLOW} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
        </Lab>
      ),
    },
  ],
  retry: 'Riprova con altre scintille',
  tiebreak: 'A parità di scintille è pari merito.',
})
