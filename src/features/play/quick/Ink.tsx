import { useEffect, useRef, useState } from 'react'
import { sum } from '../../../../shared/quick/common.ts'
import {
  cardOf,
  INK_MS,
  INK_STUN_MS,
  inkRules,
  MIN_ANSWER_MS,
  readAnswers,
  rightTint,
  worthOf,
  type InkData,
  type InkMove,
} from '../../../../shared/quick/ink.ts'
import { play } from '../../../audio/engine.ts'
import { Count, Finger, INK, makeQuick, Scene, Stage, YELLOW, type QuickLastProps, type QuickPlayProps } from './Quick.tsx'
import { Fair } from './decor.tsx'
import css from './Quick.module.css'

/** I quattro colori, nell'ordine dei bottoni: i nomi e le tinte. */
const TINTS = [
  { name: 'ROSSO', color: '#f0323c' },
  { name: 'GIALLO', color: '#ffc800' },
  { name: 'VERDE', color: '#17b26a' },
  { name: 'BLU', color: '#2f7bff' },
] as const

const Word = ({ word, ink, size }: { word: number; ink: number; size: number }) => (
  <text
    fontSize={size}
    fontWeight="900"
    textAnchor="middle"
    dominantBaseline="central"
    fill={TINTS[ink]!.color}
    stroke={INK}
    strokeWidth={size * 0.16}
    strokeLinejoin="round"
    paintOrder="stroke"
  >
    {TINTS[word]!.name}
  </text>
)

function Play({ data, save, finish, error }: QuickPlayProps<InkData, InkMove>) {
  const run = useRef({ answers: [] as number[], last: 0, free: 0 })
  const [answers, setAnswers] = useState<number[]>([])
  const [stunned, setStunned] = useState(false)
  const [over, setOver] = useState(false)
  const started = answers.length > 0
  const now = readAnswers(data, { answers })!
  const { word, ink, read } = cardOf(data.cards[answers.length]!)

  const answer = (tint: number) => {
    const r = run.current
    const at = Math.round(performance.now())
    const gap = r.answers.length ? at - r.last : 0
    if (over || (r.answers.length && (gap < MIN_ANSWER_MS || at < r.free))) return
    if (sum(r.answers.map((a) => Math.floor(a / 4))) + gap > INK_MS) return
    const right = tint === rightTint(data.cards[r.answers.length]!)
    r.answers.push(gap * 4 + tint)
    r.last = at
    save({ answers: [...r.answers] })
    setAnswers([...r.answers])
    play(right ? 'quick.good' : 'quick.bad', { n: Math.min(10, now.streak) })
    if (right) return
    // Un attimo in più della pausa, così il conto torna anche arrotondando.
    r.free = at + INK_STUN_MS + 5
    setStunned(true)
    setTimeout(() => setStunned(false), INK_STUN_MS)
  }
  useEffect(() => {
    if (!started) return
    const ticks = [3, 2, 1].map((left) => setTimeout(() => play('game.tick'), INK_MS - left * 1000))
    const end = setTimeout(() => {
      setOver(true)
      play('game.win')
      finish({ answers: [...run.current.answers] })
    }, INK_MS)
    return () => [...ticks, end].forEach(clearTimeout)
  }, [started]) // eslint-disable-line react-hooks/exhaustive-deps

  const worth = worthOf(now.streak)
  return (
    <Stage
      sky={read ? '#5a3fc0' : '#ffb84d'}
      sign={
        <>
          <Count>{now.points}</Count> {now.points === 1 ? 'punto' : 'punti'}
        </>
      }
      clock={started ? INK_MS : null}
      over={over ? 'Tempo!' : null}
      error={error}
    >
      <Scene
        label=""
        back={(high) => <Fair high={high} tents={read ? '#5038b0' : '#f3a53a'} ground={read ? '#3c2791' : '#d98324'} floor={38} />}
      />
      <div className={`${css.board} ${css.card} ${read ? css.read : ''} ${stunned ? css.shake : ''}`} aria-live="polite">
        <p key={read ? 'leggi' : 'inchiostro'} className={css.ask}>
          {read ? 'LEGGI la parola' : 'Tocca l’INCHIOSTRO'}
        </p>
        <svg key={answers.length} viewBox="0 0 100 34" className={css.word} role="img" aria-label={TINTS[word].name}>
          <g transform="translate(50 17)">
            <Word word={word} ink={ink} size={23} />
          </g>
        </svg>
        {worth > 1 && (
          <b key={worth} className={css.worth}>
            ×{worth}
          </b>
        )}
      </div>
      <div className={css.answers} style={{ opacity: stunned ? 0.45 : 1 }}>
        {TINTS.map(({ name, color }, i) => (
          <button
            key={name}
            type="button"
            className={`${css.answer} ${css.tint}`}
            style={{ background: color }}
            aria-label={name}
            data-sound="none"
            disabled={over}
            onPointerDown={() => answer(i)}
          />
        ))}
      </div>
    </Stage>
  )
}

/** Tutte le risposte in fila: più la barretta è alta, più valeva. */
function Last({ data, move, color }: QuickLastProps<InkData, InkMove>) {
  let streak = 0
  const bars = move.answers.map((answer, i) => {
    const right = answer % 4 === rightTint(data.cards[i]!)
    const worth = right ? worthOf(streak) : 0
    streak = right ? streak + 1 : 0
    return worth
  })
  const wide = Math.min(6, 112 / Math.max(1, bars.length))
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#5a3fc0' }}>
      <path d="M4 72H116" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity=".5" />
      <g transform={`translate(${60 - (wide * bars.length) / 2} 72)`}>
        {bars.map((worth, i) => (
          <rect
            key={i}
            x={i * wide + wide * 0.1}
            y={worth ? -worth * 19 : 1}
            width={wide * 0.8}
            height={worth ? worth * 19 : 7}
            rx={wide * 0.25}
            fill={worth ? color : '#ff5a5f'}
          />
        ))}
      </g>
    </svg>
  )
}

const Card = ({ word, ink, read, press }: { word: number; ink: number; read?: boolean; press?: number }) => (
  <>
    <rect width="100" height="100" fill={read ? '#5a3fc0' : '#ffb84d'} />
    <rect x="6" y="6" width="88" height="42" rx="8" fill={read ? '#33276d' : '#fff4e0'} stroke={INK} strokeWidth="3" />
    <text x="50" y="18" fontSize="9" fontWeight="900" textAnchor="middle" fill={read ? '#fff' : INK}>
      {read ? 'LEGGI' : 'INCHIOSTRO'}
    </text>
    <g transform="translate(50 32)">
      <Word word={word} ink={ink} size={19} />
    </g>
    {TINTS.map(({ color }, i) => (
      <rect key={i} x={6 + i * 22.6} y="56" width="20" height="24" rx="5" fill={color} stroke={INK} strokeWidth="3" />
    ))}
    {press !== undefined && <Finger x={16 + press * 22.6} y={72} size={0.7} />}
  </>
)
export const inkClient = makeQuick({
  id: 'colori',
  rules: inkRules,
  Play,
  Last,
  title: 'Le risposte',
  detail(data, move) {
    const end = readAnswers(data, move)
    return end ? `${end.right} giuste, ${end.best} di fila` : ''
  },
  guide: [
    { text: 'Tocca il verde', art: <Card word={0} ink={2} press={2} /> },
    { text: 'Leggi: è rosso', art: <Card word={0} ink={2} read press={0} /> },
    {
      text: 'Di fila: ×2, ×3',
      art: (
        <>
          <rect width="100" height="100" fill="#ffb84d" />
          {[1, 2, 3].map((n) => (
            <g key={n} transform={`translate(${n * 28 - 6} 84)`}>
              <rect x="-11" y={-n * 20} width="22" height={n * 20} rx="5" fill={YELLOW} stroke={INK} strokeWidth="3" />
              <text y={-n * 20 - 5} fontSize="15" fontWeight="900" textAnchor="middle" fill={INK}>
                ×{n}
              </text>
            </g>
          ))}
        </>
      ),
    },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di punti vince chi ha dato più risposte giuste.',
})
