import { useRef, useState } from 'react'
import { MATHS_LIMIT_MS, mathsRules, SUMS, WRONG_MS, type MathsData, type MathsMove } from '../../../../shared/quick/maths.ts'
import { play } from '../../../audio/engine.ts'
import { secondsText } from '../games/words.ts'
import { Count, Finger, INK, makeQuick, Scene, MINT, Stage, useTicks, YELLOW, type QuickLastProps, type QuickPlayProps } from './Quick.tsx'
import { Fair } from './decor.tsx'
import css from './Quick.module.css'

function Play({ data, startedAt, save, finish, error }: QuickPlayProps<MathsData, MathsMove>) {
  const picks = useRef<number[]>([])
  const [done, setDone] = useState<number[]>([])
  const [ms, setMs] = useState(0)
  const at = Math.min(SUMS - 1, done.length)
  const over = done.length === SUMS
  const wrong = done.filter((pick, i) => pick !== data.sums[i]!.right).length
  const clock = () => Math.min(MATHS_LIMIT_MS, Math.max(0, Date.now() - startedAt))
  useTicks(
    () => true,
    () => {
      if (picks.current.length < SUMS) setMs(Math.floor(clock() / 100) * 100)
    },
  )
  const pick = (choice: number) => {
    const n = picks.current.length
    if (n >= SUMS) return
    const right = choice === data.sums[n]!.right
    const now = clock()
    picks.current.push(choice)
    setDone([...picks.current])
    save({ picks: [...picks.current], ms: MATHS_LIMIT_MS })
    play(right ? 'quick.good' : 'quick.bad', { n })
    if (picks.current.length < SUMS) return
    setMs(now)
    play('game.win', { after: 200 })
    finish({ picks: [...picks.current], ms: now })
  }
  const slip = done.length > 0 && done.at(-1) !== data.sums[done.length - 1]!.right
  return (
    <Stage
      sky="#7cc9b5"
      sign={
        <>
          <Count>{secondsText(ms + wrong * WRONG_MS, over ? 2 : 1).replace(' s', '')}</Count> secondi
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
    >
      <Scene label="" back={(high) => <Fair high={high} tents="#69b7a3" ground="#4d9d88" floor={38} />} />
      <div className={css.board} aria-live="polite">
        {/* Gli scarabocchi di gesso rimasti sulla lavagna. */}
        <svg viewBox="0 0 100 50" className={css.chalk} aria-hidden="true">
          <path d="M8 6v8M4 10h8M88 7l6 6M94 7l-6 6M6 41h8M86 41h9M90.5 37.6v.1M90.5 44.4v.1M22 5q4-3 7 0t7 0M70 46h9" />
        </svg>
        <span key={at}>{data.sums[at]!.text}</span>
      </div>
      {slip && (
        <p key={done.length} className={css.fine}>
          +{WRONG_MS / 1000} secondi
        </p>
      )}
      <ol className={css.dots} style={{ position: 'absolute', top: 76, left: '50%', translate: '-50% 0' }} aria-hidden="true">
        {data.sums.map((sum, i) => (
          <li key={i} className={i < done.length ? (done[i] === sum.right ? css.good : css.bad) : i === at ? css.now : undefined} />
        ))}
      </ol>
      <div className={css.answers}>
        {data.sums[at]!.options.map((value, i) => (
          <button key={`${at}-${i}`} type="button" className={css.answer} data-sound="none" disabled={over} onPointerDown={() => pick(i)}>
            {value}
          </button>
        ))}
      </div>
    </Stage>
  )
}

function Last({ data, move }: QuickLastProps<MathsData, MathsMove>) {
  return (
    <div className={css.tally}>
      {data.sums.map((sum, i) => {
        const pick = move.picks[i]
        const right = pick === sum.right
        return (
          <i
            key={i}
            className={pick === undefined ? undefined : right ? css.good : css.bad}
            title={`${sum.text} = ${sum.options[sum.right]}`}
          >
            {pick === undefined ? '' : right ? '✓' : '✗'}
          </i>
        )
      })}
    </div>
  )
}

const Card = ({ x, y, text, fill = '#fff4e0' }: { x: number; y: number; text: string; fill?: string }) => (
  <g transform={`translate(${x} ${y})`}>
    <rect x="-18" y="-13" width="36" height="26" rx="7" fill={fill} stroke={INK} strokeWidth="3" />
    <text y="7" fontSize="19" fontWeight="900" textAnchor="middle" fill={INK}>
      {text}
    </text>
  </g>
)
const Board = ({ text }: { text: string }) => (
  <>
    <rect width="100" height="100" fill="#7cc9b5" />
    <rect x="9" y="9" width="82" height="38" rx="7" fill="#1f5a4c" stroke="#a5633a" strokeWidth="5" />
    <text x="50" y="37" fontSize="25" fontWeight="900" textAnchor="middle" fill="#fff">
      {text}
    </text>
  </>
)
export const mathsClient = makeQuick({
  id: 'conti',
  rules: mathsRules,
  Play,
  Last,
  title: 'Le risposte',
  detail(data, { picks }) {
    const right = picks.filter((pick, i) => pick === data.sums[i]!.right).length
    return `${right} ${right === 1 ? 'giusta' : 'giuste'} su ${SUMS}`
  },
  guide: [
    {
      text: 'Leggi il conto',
      art: (
        <>
          <Board text="6 × 7" />
          <Card x={28} y={72} text="42" />
          <Card x={72} y={72} text="43" />
        </>
      ),
    },
    {
      text: 'Tocca il risultato',
      art: (
        <>
          <Board text="6 × 7" />
          <Card x={28} y={68} text="42" fill={MINT} />
          <Card x={72} y={68} text="43" />
          <Finger x={36} y={74} size={0.75} />
        </>
      ),
    },
    {
      text: 'Errore: +4 s',
      art: (
        <>
          <Board text="6 × 7" />
          <Card x={28} y={72} text="42" />
          <Card x={72} y={72} text="43" fill="#ff8270" />
          <text
            x="72"
            y="98"
            fontSize="13"
            fontWeight="900"
            textAnchor="middle"
            fill={YELLOW}
            stroke={INK}
            strokeWidth="4"
            paintOrder="stroke"
          >
            +4 s
          </text>
        </>
      ),
    },
  ],
  retry: 'Altri dieci conti',
  tiebreak: 'A parità di tempo vince chi ha dato più risposte giuste.',
})
