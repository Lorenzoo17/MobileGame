import { useEffect, useRef, useState } from 'react'
import {
  FLASH_MS,
  GUESSES,
  heapPoints,
  howmanyRules,
  MOST,
  TRAY,
  type Heap,
  type HowmanyData,
  type HowmanyMove,
} from '../../../../shared/quick/howmany.ts'
import { play } from '../../../audio/engine.ts'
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
  useDrag,
  useKeys,
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import css from './Quick.module.css'

const READY_MS = 1_100
const LOOK_MS = 1_900
/** Da dove parte il selettore. */
const FIRST = 15

/** Le cose da contare, larghe circa 9: caramella, stella, pesce, fiore, palloncino, ghiacciolo. */
const THINGS = [
  <>
    <path d="M-2 0L-4.8-2.6V2.6zM2 0L4.8-2.6V2.6z" fill="#fff4e0" />
    <circle r="2.8" fill={CORAL} />
  </>,
  <path d="M0-4.6l1.4 3 3.2.4-2.4 2.2.7 3.3L0 2.7l-2.9 1.6.7-3.3-2.4-2.2 3.2-.4z" fill={YELLOW} />,
  <>
    <path d="M2 0l3-2.8v5.6z" fill="#ff8a3d" />
    <ellipse cx="-1" rx="3.8" ry="2.7" fill="#ff8a3d" />
    <circle cx="-2.6" cy="-.6" r=".5" fill={INK} stroke="none" />
  </>,
  <>
    {[0, 72, 144, 216, 288].map((a) => (
      <ellipse key={a} cy="-2.7" rx="1.7" ry="2" transform={`rotate(${a})`} fill="#ff9fd0" />
    ))}
    <circle r="1.6" fill={YELLOW} />
  </>,
  <>
    <path d="M0 3l-1 1.5h2z" fill={MINT} />
    <ellipse cy="-.7" rx="3.4" ry="3.8" fill={MINT} />
  </>,
  <>
    <path d="M-.6 2h1.2v2.8H-.6z" fill="#e8b57c" />
    <path d="M-2.6 2.2V-2a2.6 2.6 0 0 1 5.2 0v4.2z" fill="#74ccff" />
  </>,
]
const Pile = ({ heap }: { heap: Heap }) => (
  <g stroke={INK} strokeWidth=".7" strokeLinejoin="round">
    {heap.spots.map(([x, y], i) => (
      <g key={i} transform={`translate(${x} ${y})`}>
        {THINGS[heap.things]}
      </g>
    ))}
  </g>
)

type Phase = 'pronti' | 'guarda' | 'scegli' | 'conta'
function Play({ data, save, finish, error }: QuickPlayProps<HowmanyData, HowmanyMove>) {
  const [guesses, setGuesses] = useState<number[]>([])
  const [phase, setPhase] = useState<Phase>('pronti')
  const [value, setValue] = useState(FIRST)
  const exact = useRef(FIRST)
  const n = Math.min(GUESSES - 1, phase === 'conta' ? guesses.length - 1 : guesses.length)
  const heap = data.heaps[n]!
  const real = heap.spots.length
  const over = guesses.length === GUESSES
  const points = guesses.reduce((all, guess, i) => all + heapPoints(data.heaps[i]!.spots.length, guess), 0)

  useEffect(() => {
    if (phase !== 'pronti' && phase !== 'guarda') return
    const next = setTimeout(
      () => {
        if (phase === 'pronti') play('quick.show')
        setPhase(phase === 'pronti' ? 'guarda' : 'scegli')
      },
      phase === 'pronti' ? READY_MS : FLASH_MS,
    )
    return () => clearTimeout(next)
  }, [phase])

  const move = (to: number) => {
    if (phase !== 'scegli') return
    exact.current = within(to, 1, MOST)
    const next = Math.round(exact.current)
    if (next !== value) play('quick.turn')
    setValue(next)
  }
  const drag = useDrag((dx) => dx && move(exact.current + dx * MOST * 0.8))
  const nudge = (by: number) => () => move(Math.round(exact.current) + by)
  useKeys({ ArrowLeft: nudge(-1), ArrowRight: nudge(1) })
  const confirm = () => {
    if (phase !== 'scegli') return
    const next = [...guesses, value]
    const won = heapPoints(real, value)
    play(won > 100 ? 'quick.star' : won > 40 ? 'quick.good' : 'quick.bad', { n: Math.floor(won / 12) })
    setGuesses(next)
    setPhase('conta')
    save({ guesses: next })
    if (next.length === GUESSES) return finish({ guesses: next })
    setTimeout(() => {
      exact.current = FIRST
      setValue(FIRST)
      setPhase('pronti')
    }, LOOK_MS)
  }
  const press = (act: () => void) => ({
    type: 'button' as const,
    'data-sound': 'none',
    onPointerDown: (event: React.PointerEvent) => {
      event.stopPropagation()
      act()
    },
  })
  return (
    <Stage
      sky="#8a4fd0"
      sign={
        <>
          <Count>{points}</Count> punti
          <span className={css.aside}>
            {n + 1} di {GUESSES}
          </span>
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
      {...drag}
    >
      <Scene label="" back={(high) => <Fair high={high} tents="#9a62dd" ground="#5f2fa3" floor={30} />} />
      <div className={`${css.paper} ${css.heap}`}>
        <svg viewBox={`0 0 ${TRAY} ${TRAY}`} role="img" aria-label={phase === 'guarda' ? 'Guarda quante sono' : 'Quante erano?'}>
          {/* La tovaglia: il bordo rosso con i festoni sta fuori dal riquadro delle cose da contare. */}
          <g stroke={INK} strokeWidth=".9">
            {[0, 180].map((turn) => (
              <path key={turn} transform={`rotate(${turn} 50 50)`} d={`M0-1${'a5 3 0 0 1 10 0'.repeat(10)}z`} fill="#fff" />
            ))}
            <rect x="-1.4" y="-1.4" width={TRAY + 2.8} height={TRAY + 2.8} rx="5" fill={CORAL} />
          </g>
          <rect
            x="-.2"
            y="-.2"
            width={TRAY + 0.4}
            height={TRAY + 0.4}
            rx="4"
            fill="none"
            stroke="#fff"
            strokeWidth=".6"
            strokeDasharray="2 1.6"
          />
          <rect x="1" y="1" width={TRAY - 2} height={TRAY - 2} rx="3.4" fill="#fffaf0" />
          {(phase === 'guarda' || phase === 'conta') && <Pile heap={heap} />}
          {phase === 'pronti' && (
            <text x="50" y="54" className={css.say} fontSize="11" fill="#fff">
              Occhi aperti…
            </text>
          )}
          {phase === 'scegli' && (
            <>
              <text x="50" y="30" className={css.say} fontSize="11" fill="#fff">
                Quante erano?
              </text>
              <text x="50" y="72" className={css.say} fontSize="38" fill={YELLOW}>
                {value}
              </text>
            </>
          )}
        </svg>
      </div>
      {phase === 'conta' ? (
        // Il numero vero sta sotto il mucchio, così si può ricontare.
        <p className={css.truth}>
          Erano <b>{real}</b>
          <span className={guesses[n] === real ? css.right : undefined}>
            {guesses[n] === real ? 'Esatto!' : `tu ${guesses[n]}`} +{heapPoints(real, guesses[n]!)}
          </span>
        </p>
      ) : (
        <div className={css.dial} style={{ opacity: phase === 'scegli' ? 1 : 0.35 }}>
          <button aria-label="Uno di meno" {...press(nudge(-1))}>
            −
          </button>
          <div className={css.rail}>
            <i style={{ left: `${((value - 1) / (MOST - 1)) * 100}%` }} />
          </div>
          <button aria-label="Uno di più" {...press(nudge(1))}>
            +
          </button>
        </div>
      )}
      <button
        type="button"
        className={css.done}
        disabled={phase !== 'scegli'}
        data-sound="none"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={confirm}
      >
        Fatto
      </button>
    </Stage>
  )
}

/** Per ogni mucchio: quante erano davvero e quante ne ha dette. */
function Last({ data, move, color }: QuickLastProps<HowmanyData, HowmanyMove>) {
  const tall = (count: number) => (58 * count) / 45
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#8a4fd0' }}>
      {data.heaps.map(({ spots }, i) => {
        const guess = move.guesses[i]
        return (
          <g key={i} transform={`translate(${12 + i * 19.2} 76)`}>
            <rect x="-7" y={-tall(spots.length)} width="7" height={tall(spots.length)} rx="2" fill="#fff" />
            {guess !== undefined && (
              <rect x="1" y={-tall(guess)} width="7" height={Math.max(1, tall(guess))} rx="2" fill={color} stroke={INK} strokeWidth="1" />
            )}
            {guess === spots.length && (
              <path
                d="M.5-8l1.9 4 4.3.6-3.2 3 .9 4.4L.5 2l-3.9 2 .9-4.4-3.2-3 4.3-.6z"
                transform={`translate(0 ${-tall(guess) - 5}) scale(.8)`}
                fill={YELLOW}
                stroke={INK}
                strokeWidth="1"
              />
            )}
          </g>
        )
      })}
    </svg>
  )
}

const HEAP: Heap = {
  things: 0,
  spots: [
    [24, 28],
    [52, 20],
    [78, 34],
    [36, 52],
    [66, 58],
    [22, 74],
    [50, 80],
    [80, 80],
  ],
}
const Sheet = ({ children }: { children: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#fff4e0" />
    {children}
  </>
)
export const howmanyClient = makeQuick({
  id: 'quanti',
  rules: howmanyRules,
  Play,
  Last,
  title: 'Erano e ha detto',
  detail(data, { guesses }) {
    const right = guesses.filter((guess, i) => guess === data.heaps[i]!.spots.length).length
    return `${right} ${right === 1 ? 'esatta' : 'esatte'} su ${GUESSES}`
  },
  guide: [
    {
      text: 'Un’occhiata',
      art: (
        <Sheet>
          <g stroke={INK} strokeWidth=".7" strokeLinejoin="round">
            {HEAP.spots.map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y}) scale(2.3)`}>
                {THINGS[0]}
              </g>
            ))}
          </g>
        </Sheet>
      ),
    },
    {
      text: 'Quante erano?',
      art: (
        <Sheet>
          <text x="50" y="52" className={css.say} fontSize="44" fill={YELLOW}>
            8
          </text>
          <rect x="12" y="70" width="76" height="8" rx="4" fill={INK} />
          <circle cx="36" cy="74" r="9" fill={YELLOW} stroke={INK} strokeWidth="3" />
          <Finger x={42} y={76} size={0.6} />
        </Sheet>
      ),
    },
    {
      text: 'Esatto: +50',
      art: (
        <Sheet>
          <g transform="translate(50 46) scale(7.4)" stroke={INK} strokeWidth=".45" strokeLinejoin="round">
            {THINGS[1]}
          </g>
        </Sheet>
      ),
    },
  ],
  retry: 'Riprova con altri mucchi',
  tiebreak: 'A parità di punti vince chi ha dato più risposte esatte.',
})
