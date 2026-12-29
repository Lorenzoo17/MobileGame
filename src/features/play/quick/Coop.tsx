import { useRef, useState } from 'react'
import { coopRules, insideOf, PATH, paceOf, ROOM, TURNS, type CoopData, type CoopMove, type Hen } from '../../../../shared/quick/coop.ts'
import { play } from '../../../audio/engine.ts'
import { HenFront, HenSide } from './hens.tsx'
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
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import css from './Quick.module.css'

/** Prima che escano le galline di un giro, in scatti. */
const READY_TICKS = 62
/** Quanto si guarda dentro la casetta prima del giro dopo. */
const LOOK_MS = 1_700
/** Il centro delle due porte. */
const DOORS = [34.5, 65.5] as const
/** Dietro la parete di mezzo una gallina non si vede più. */
const HIDDEN = 15.5
const WALL = '#e8604c'
const DIGITS = Array.from({ length: ROOM + 1 }, (_, i) => i)

/** Le misure della casetta: la tastiera sta sotto, e la casetta riempie quello che resta. */
function sizes(high: number) {
  const floor = high - 54
  const wall = floor - within(floor - 62, 36, 62)
  return { floor, wall, top: wall - 33 }
}

/** Dov'è una gallina a un certo scatto; null se non si vede. */
function placeOf({ at, door, walk }: Hen, t: number, pace: number) {
  const dir = door === 0 ? 1 : -1
  const since = (t - at) * pace
  // Quanto è fuori dalla porta: sotto zero è dentro.
  let out = walk === 'entra' ? -since : since
  let face = walk === 'entra' ? dir : -dir
  let still = false
  if (walk === 'ripensa' || walk === 'affaccia') {
    const away = Math.max(0, Math.abs(since) - 5)
    still = away === 0
    out = walk === 'ripensa' ? 3 + away : -4 - away
    face = (walk === 'ripensa') === since < 0 ? dir : -dir
  }
  if (out < -HIDDEN || out > PATH + 3) return null
  return { x: DOORS[door] - dir * out, y: walk === 'esce' ? within(out / 3, 0, 1) * 3 - 1 : -1, face, still, out }
}

const arch = (x: number, floor: number) => `M${x - 7.5} ${floor}v-14a7.5 7.5 0 0 1 15 0v14z`
/** La casetta: open fa sparire la parete, e si vede chi c'è dentro. */
function House({ high, shut, open }: { high: number; shut: boolean; open?: number }) {
  const { floor, wall, top } = sizes(high)
  const tall = floor - wall
  return (
    <g stroke={INK} strokeWidth="1.2" strokeLinejoin="round" strokeLinecap="round">
      {open === undefined ? (
        <>
          <path
            fillRule="evenodd"
            d={`M22 ${wall}H78V${floor}H22z ${DOORS.map((x) => arch(x, floor)).join(' ')}`}
            fill={WALL}
            stroke="none"
          />
          <path
            d={`M22 ${wall + tall * 0.24}H78M22 ${wall + tall * 0.48}H78M22 ${floor - 7}h5M42 ${floor - 7}h16M73 ${floor - 7}h5`}
            stroke="#c2432f"
            strokeWidth=".9"
          />
          <path d={`M22 ${wall}V${floor}h5M42 ${floor}h16M73 ${floor}h5V${wall}`} fill="none" />
          {DOORS.map((x) => (
            <g key={x}>
              <path d={arch(x, floor)} fill={shut ? '#a5683a' : 'none'} stroke="#fff4e0" strokeWidth="2.6" />
              {shut && <path d={`M${x - 7} ${floor - 4}l14-11M${x - 7} ${floor - 15}l14 11`} stroke="#7d4a26" />}
              <path d={arch(x, floor)} fill="none" strokeWidth=".8" />
            </g>
          ))}
          <circle cx="50" cy={floor - 14} r="5.4" fill={shut ? YELLOW : '#fff4e0'} />
          <text x="50" y={floor - 11} fontSize="8.4" fontWeight="900" textAnchor="middle" fill={INK} stroke="none">
            ?
          </text>
        </>
      ) : (
        <>
          <path d={`M22 ${wall}H78V${floor}H22z`} fill="#ffdf94" />
          {[0, 1, 2]
            .filter((row) => row * 3 < Math.max(1, open))
            .map((row) => (
              <path key={row} d={`M24 ${floor - 1 - row * 13.4}h52`} stroke="#a5683a" strokeWidth="2" />
            ))}
          {Array.from({ length: open }, (_, i) => (
            <g key={i} transform={`translate(${33 + (i % 3) * 17} ${floor - 2 - Math.floor(i / 3) * 13.4}) scale(.78)`}>
              <HenFront plume={i} />
            </g>
          ))}
        </>
      )}
      {/* Il galletto segnavento: sui telefoni bassi non ci sta. */}
      {top > 38 && (
        <>
          <path d={`M50 ${top}V${top - 9}M44 ${top - 6.4}h12`} fill="none" />
          <path
            d={`M45.6 ${top - 9}q1 3 4.4 2.6q3.6 0 4-3.8l1.8-.4-1.7-1.2q-2.2-1.8-3 1q-2.6 1.6-5.5 1.8z`}
            fill={YELLOW}
            strokeWidth=".8"
          />
        </>
      )}
      <path d={`M14 ${wall + 3}L50 ${top}L86 ${wall + 3}L82 ${wall + 7}H18z`} fill="#5a3d99" />
      <path d={`M24.5 ${wall - 2}h51M34 ${wall - 10.6}h32`} stroke="#432a7c" />
      <circle cx="50" cy={wall - 11} r="6" fill="#fff4e0" />
      <path d={`M50 ${wall - 17}v12M44 ${wall - 11}h12`} strokeWidth=".9" />
    </g>
  )
}
const Back = ({ high }: { high: number }) => {
  const { floor, wall } = sizes(high)
  return (
    <>
      <Fair high={high} tents="#8fd4ef" ground="#7ccf63" floor={high - floor + 5} />
      <circle cx="86" cy={wall - 34} r="8" fill={YELLOW} />
      <path d={`M4 ${wall - 24}a5 5 0 0 1 8-4 6 6 0 0 1 11 2 4 4 0 0 1 0 8H8a4 4 0 0 1-4-6z`} fill="#fff" opacity=".9" />
      {/* Lo steccato, dietro la casetta. */}
      <g fill="#fff4e0" stroke={INK} strokeWidth=".7" strokeLinejoin="round">
        <path d={`M-2 ${floor - 12}h104v3H-2zM-2 ${floor - 6}h104v3H-2z`} />
        {[3, 14, 86, 97].map((x) => (
          <path key={x} d={`M${x - 2} ${floor}v-15l2-3 2 3v15z`} />
        ))}
      </g>
      <path d={`M0 ${floor - 0.6}h100v9H0z`} fill="#e9c987" />
      <path d={`M0 ${floor + 8}q12 3 25 0t25 0 25 0 25 0v${high}H0z`} fill="#7ccf63" />
      <g fill="#c79a52">
        {[6, 15, 30, 71, 88, 95].map((x, i) => (
          <ellipse key={x} cx={x} cy={floor + 3 + (i % 3) * 1.8} rx="1" ry=".5" />
        ))}
      </g>
      <path d={DOORS.map((x) => arch(x, floor)).join('')} fill="#3a1c33" />
      <path d={`M42 ${wall + 4}h16V${floor}h-16z`} fill="#3a1c33" />
    </>
  )
}

type Phase = 'pronti' | 'guarda' | 'scegli' | 'conta'
function Play({ data, save, finish, error }: QuickPlayProps<CoopData, CoopMove>) {
  const [phase, setPhase] = useState<Phase>('pronti')
  const [guesses, setGuesses] = useState<number[]>([])
  const [over, setOver] = useState<string | null>(null)
  const run = useRef({ ready: 0, tick: 0, phase: 'pronti' as Phase, done: false })
  const hens = useRef<(SVGGElement | null)[]>([])
  const legs = useRef<(SVGGElement | null)[]>([])
  const n = Math.min(TURNS - 1, phase === 'conta' ? guesses.length - 1 : guesses.length)
  const turn = data.turns[n]!
  const pace = paceOf(n)
  const real = insideOf(turn)
  const said = guesses[n]

  const go = (next: Phase) => {
    run.current.phase = next
    setPhase(next)
  }
  const answer = (guess: number) => {
    if (run.current.phase !== 'scegli') return
    const next = [...guesses, guess]
    const right = guess === real
    setGuesses(next)
    save({ guesses: next })
    play(right ? 'quick.good' : 'quick.bad', { n })
    if (right && next.length < TURNS) {
      go('conta')
      setTimeout(() => {
        run.current.ready = 0
        run.current.tick = 0
        go('pronti')
      }, LOOK_MS)
      return
    }
    go('conta')
    setOver(right ? 'Tutti giusti!' : real === 1 ? 'Era una sola!' : `Erano ${real}!`)
    play(right ? 'game.win' : 'game.over', { after: 250 })
    finish({ guesses: next })
  }
  useKeys(Object.fromEntries(DIGITS.map((digit) => [String(digit), () => answer(digit)])))

  useTicks(
    () => {
      const r = run.current
      if (r.phase === 'pronti') {
        if (++r.ready >= READY_TICKS) go('guarda')
        return true
      }
      if (r.phase !== 'guarda') return false
      r.tick++
      for (const [i, { at, walk }] of turn.hens.entries()) if (r.tick === at && (walk !== 'esce' || i % 2)) play('quick.cluck', { n: i })
      if (r.tick >= turn.ticks) {
        play('quick.door')
        go('scegli')
      }
      return true
    },
    (part) => {
      const r = run.current
      const t = r.tick + part
      turn.hens.forEach((hen, i) => {
        const at = r.phase === 'guarda' ? placeOf(hen, t, pace) : null
        if (!at) return setAt(hens.current[i] ?? null, 'translate(-60 0)')
        const beat = at.still ? 0 : Math.sin(at.x * 0.85)
        setAt(
          hens.current[i] ?? null,
          `translate(${at.x} ${at.y - Math.abs(beat) * 0.9}) scale(${at.face} 1) rotate(${at.still ? Math.sin(t / 3) * 5 : beat * 3})`,
        )
        const [left, right] = legs.current[i]?.children ?? []
        setAt((left as SVGElement) ?? null, `translate(-1.6 -3.6) rotate(${beat * 38})`)
        setAt((right as SVGElement) ?? null, `translate(1.2 -3.6) rotate(${-beat * 38})`)
      })
    },
  )
  const shown = phase === 'conta'
  return (
    <Stage
      sky="#a9e4f7"
      sign={
        <>
          Giro <Count>{n + 1}</Count>
          <span className={css.aside}>{turn.hens.length} passaggi</span>
        </>
      }
      hint={null}
      over={over}
      error={error}
    >
      <Scene
        label={shown ? `Dentro ce ne sono ${real}` : 'Le galline entrano ed escono dalla casetta'}
        back={(high) => <Back high={high} />}
      >
        {(high) => {
          const { floor, wall } = sizes(high)
          return (
            <>
              <g transform={`translate(0 ${floor})`}>
                {/* Chi va verso la porta passa dietro, chi se ne va passa davanti. */}
                {turn.hens
                  .map((hen, i) => ({ hen, i }))
                  .sort((a, b) => Number(a.hen.walk === 'esce') - Number(b.hen.walk === 'esce'))
                  .map(({ i }) => (
                    <g key={`${n}-${i}`} ref={(node) => void (hens.current[i] = node)} transform="translate(-60 0)">
                      <HenSide plume={i + n} legs={(node) => void (legs.current[i] = node)} />
                    </g>
                  ))}
              </g>
              <House high={high} shut={phase === 'scegli'} open={shown ? real : undefined} />
              {phase === 'pronti' && (
                <text x="50" y={wall + 15.5} className={css.say} fontSize="7.4" fill="#fff">
                  {n ? 'Si ricomincia!' : 'È vuota: conta!'}
                </text>
              )}
              {phase === 'scegli' && (
                <text x="50" y={wall + 15.5} className={css.say} fontSize="7.4" fill={YELLOW}>
                  Quante dentro?
                </text>
              )}
            </>
          )
        }}
      </Scene>
      <div className={css.keys} style={{ opacity: phase === 'scegli' || shown ? 1 : 0.4 }}>
        {DIGITS.map((digit) => (
          <button
            key={digit}
            type="button"
            data-sound="none"
            disabled={phase !== 'scegli'}
            className={shown ? (digit === real ? css.good : digit === said ? css.bad : undefined) : undefined}
            onPointerDown={() => answer(digit)}
          >
            {digit}
          </button>
        ))}
      </div>
    </Stage>
  )
}

/** La casetta dell'ultimo giro: chi c'era dentro, e quante ne ha dette. */
function Last({ data, move: { guesses }, color }: QuickLastProps<CoopData, CoopMove>) {
  const n = Math.max(0, guesses.length - 1)
  const real = insideOf(data.turns[n]!)
  const right = guesses[n] === real
  return (
    <svg viewBox="-6 24 112 96" style={{ background: '#a9e4f7' }}>
      <path d="M-60 103h220v60H-60z" fill="#7ccf63" />
      <House high={158} shut={false} open={guesses.length ? real : 0} />
      <text x="50" y="116" className={css.say} fontSize="9" fill={color} display={guesses.length ? undefined : 'none'}>
        {right ? `${real}, giusto!` : `risposta: ${guesses[n]}`}
      </text>
    </svg>
  )
}

const Yard = ({ children }: { children: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#a9e4f7" />
    <path d="M0 76h100v24H0z" fill="#e9c987" />
    {children}
  </>
)
const Porch = ({ front }: { front?: React.ReactNode }) => (
  <>
    <path d="M34 76V46a17 17 0 0 1 34 0v30z" fill="#3a1c33" />
    {front}
    <path fillRule="evenodd" d="M26 14H100V76H26zM34 76V46a17 17 0 0 1 34 0v30z" fill={WALL} />
    <path d="M26 76V14H100M34 76V46a17 17 0 0 1 34 0v30" fill="none" stroke={INK} strokeWidth="2.6" />
  </>
)
export const coopClient = makeQuick({
  id: 'pollaio',
  rules: coopRules,
  Play,
  Last,
  title: 'L’ultimo giro',
  detail(data, { guesses }) {
    const n = guesses.length - 1
    if (n < 0) return 'nessuna risposta'
    const real = insideOf(data.turns[n]!)
    return guesses[n] === real ? 'mai un errore' : `al giro ${n + 1}, ${guesses[n]} invece di ${real}`
  },
  guide: [
    {
      text: 'Chi entra e chi esce',
      art: (
        <Yard>
          <Porch />
          <g transform="translate(24 80) scale(2.5)">
            <HenSide plume={0} />
          </g>
        </Yard>
      ),
    },
    {
      text: 'Chi ci ripensa',
      art: (
        <Yard>
          <Porch />
          <g transform="translate(30 80) scale(-2.5 2.5)">
            <HenSide plume={1} />
          </g>
          <text x="22" y="34" className={css.say} fontSize="24" fill={YELLOW}>
            ?!
          </text>
        </Yard>
      ),
    },
    {
      text: 'Quante dentro?',
      art: (
        <>
          <rect width="100" height="100" fill="#ffdf94" />
          <path d="M0 52h100M0 96h100" stroke="#a5683a" strokeWidth="6" />
          {[
            [24, 49],
            [62, 49],
            [24, 93],
          ].map(([x, y], i) => (
            <g key={i} transform={`translate(${x} ${y}) scale(2.3)`}>
              <HenFront plume={i} />
            </g>
          ))}
          <rect x="54" y="60" width="32" height="32" rx="8" fill="#fff" stroke={INK} strokeWidth="3" />
          <text x="70" y="84" fontSize="24" fontWeight="900" textAnchor="middle" fill={INK}>
            3
          </text>
          <Finger x={80} y={84} size={0.55} />
        </>
      ),
    },
  ],
  retry: 'Riprova con altre galline',
  tiebreak: 'A parità di giri vince chi, sbagliando, c’è andato più vicino.',
})
