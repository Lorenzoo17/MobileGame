import { useRef, useState } from 'react'
import {
  bestOf,
  circleRules,
  DRAWS,
  markOf,
  marksOf,
  SHEET,
  tidy,
  wobbly,
  type CircleData,
  type CircleMove,
  type Mark,
  type Spot,
} from '../../../../shared/quick/circle.ts'
import { play } from '../../../audio/engine.ts'
import { Buddy } from '../fair/Buddy.tsx'
import { percentText } from '../games/words.ts'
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
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import css from './Quick.module.css'

/** Quanto si guarda il voto prima della prova dopo. */
const LOOK_MS = 2_300
/** La tela: da sotto il cartello fin sopra le tre prove. */
const canvasOf = (high: number) => ({ top: 24, bottom: high - 33 })
const LEDGE = 31

const lineOf = (stroke: readonly Spot[]) => stroke.map(([x, y], i) => `${i ? 'L' : 'M'}${x / 10} ${y / 10}`).join('')
/** Il tratto di pennello, con il bordo scuro. */
const Brush = ({ stroke, color, wide = 3.4 }: { stroke: readonly Spot[]; color: string; wide?: number }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={lineOf(stroke)} stroke={INK} strokeWidth={wide + 1.5} />
    <path d={lineOf(stroke)} stroke={color} strokeWidth={wide} />
  </g>
)
/** Il cerchio vero, a trattini, sopra quello disegnato: si vede dove si è andati storti. */
const Ideal = ({ mark: { x, y, r } }: { mark: Mark }) => (
  <circle cx={x / 10} cy={y / 10} r={r / 10} fill="none" stroke="#fff" strokeWidth="1.1" strokeDasharray="2.6 2.6" />
)
const gradeOf = (score: number) =>
  score >= 9_500
    ? 'Perfetto!'
    : score >= 9_000
      ? 'Bellissimo!'
      : score >= 8_000
        ? 'Niente male!'
        : score >= 6_500
          ? 'Un po’ storto…'
          : 'Una patata!'
const tintOf = (value: number) => (value >= 90 ? MINT : value >= 70 ? YELLOW : CORAL)

/** Una prova finita, in piccolo: il suo cerchio e la percentuale. */
function Slot({ stroke, mark, color, best, now }: { stroke?: Spot[]; mark?: Mark | null; color: string; best: boolean; now: boolean }) {
  return (
    <g strokeLinejoin="round">
      <rect
        x="-14"
        y="-11"
        width="28"
        height="24"
        rx="4"
        fill={now ? '#fff' : stroke ? '#fff4e0' : '#a9dcc8'}
        stroke={best ? YELLOW : INK}
        strokeWidth={best ? 2.4 : 1.2}
      />
      {stroke && mark ? (
        <>
          <g transform={`translate(0 -3) scale(${65 / mark.r}) translate(${-mark.x / 10} ${-mark.y / 10})`}>
            <path
              d={lineOf(stroke)}
              fill="none"
              stroke={color}
              strokeWidth={(2 * mark.r) / 65}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
          <text y="10.6" fontSize="5.4" fontWeight="900" textAnchor="middle" fill={INK}>
            {percentText(mark.score / 100)}
          </text>
        </>
      ) : (
        <circle cy="1" r="7" fill="none" stroke={INK} strokeWidth="1.2" strokeDasharray="2 2.4" opacity=".4" />
      )}
    </g>
  )
}

const Easel = ({ high }: { high: number }) => {
  const { top, bottom } = canvasOf(high)
  return (
    <>
      <Fair high={high} tents="#5fbf9f" ground="#4aa883" floor={44} />
      <g stroke={INK} strokeWidth="1.3" strokeLinejoin="round">
        <path d={`M20 ${bottom}L10 ${high + 4}h7L28 ${bottom}zM80 ${bottom}L90 ${high + 4}h-7L72 ${bottom}z`} fill="#a5683a" />
        <rect x="2.6" y={top - 2} width="94.8" height={bottom - top + 4} rx="3" fill="#c98f5b" />
        <rect x="5.4" y={top + 1} width="89.2" height={bottom - top - 2} rx="1.6" fill="#fffaf0" />
        <rect x="-2" y={bottom + 1} width="104" height="5" rx="2" fill="#a5683a" />
      </g>
      {/* Qualche schizzo di colore sulla cornice. */}
      {[
        [9, top - 0.4, CORAL],
        [90, top + 20, YELLOW],
        [4.6, bottom - 24, MINT],
        [78, bottom + 3, '#74ccff'],
      ].map(([x, y, fill]) => (
        <circle key={String(fill)} cx={x} cy={y} r="1.7" fill={String(fill)} />
      ))}
    </>
  )
}

type Phase = 'pronto' | 'disegna' | 'voto'
function Play({ color, shape, save, finish, error }: QuickPlayProps<CircleData, CircleMove>) {
  const [strokes, setStrokes] = useState<Spot[][]>([])
  const [phase, setPhase] = useState<Phase>('pronto')
  const [live, setLive] = useState<Spot[]>([])
  const [small, setSmall] = useState(false)
  const run = useRef({ finger: null as number | null, raw: [] as Spot[], phase: 'pronto' as Phase })
  const marks = marksOf({ strokes })
  const best = bestOf(marks)
  const mark = phase === 'voto' ? marks.at(-1) : null
  const n = Math.min(DRAWS - 1, phase === 'voto' ? strokes.length - 1 : strokes.length)

  const go = (next: Phase) => {
    run.current.phase = next
    setPhase(next)
  }
  const spot = (event: React.PointerEvent<HTMLElement>): Spot => {
    const [x, y] = spotOf(event)
    return [within(x, 0, 100) * 10, within(y, 0, 200) * 10]
  }
  const down = (event: React.PointerEvent<HTMLElement>) => {
    const r = run.current
    if (r.phase !== 'pronto') return
    event.currentTarget.setPointerCapture(event.pointerId)
    r.finger = event.pointerId
    r.raw = [spot(event)]
    setSmall(false)
    setLive([...r.raw])
    go('disegna')
    play('quick.turn')
  }
  const draw = (event: React.PointerEvent<HTMLElement>) => {
    const r = run.current
    if (r.phase !== 'disegna' || r.finger !== event.pointerId) return
    const [at, last] = [spot(event), r.raw.at(-1)!]
    if (Math.abs(at[0] - last[0]) + Math.abs(at[1] - last[1]) < 4) return
    r.raw.push(at)
    setLive([...r.raw])
  }
  const lift = (event: React.PointerEvent<HTMLElement>) => {
    const r = run.current
    if (r.phase !== 'disegna' || r.finger !== event.pointerId) return
    const stroke = tidy(r.raw)
    const grade = markOf(stroke)
    if (!grade) {
      // Un tocco o un cerchietto: non si è bruciata la prova.
      setSmall(true)
      setLive([])
      play('quick.whiff')
      return go('pronto')
    }
    const next = [...strokes, stroke]
    setStrokes(next)
    save({ strokes: next })
    go('voto')
    const record = grade.score > best
    play(grade.score >= 9_000 ? 'quick.star' : grade.score >= 6_500 ? 'quick.good' : 'quick.bad', { n: Math.floor(grade.score / 1_200) })
    if (next.length === DRAWS) {
      play('game.win', { after: 500 })
      return finish({ strokes: next })
    }
    if (record && strokes.length) play('quick.neat', { n: 6, after: 260 })
    setTimeout(() => {
      setLive([])
      go('pronto')
    }, LOOK_MS)
  }
  return (
    <Stage
      sky="#8fe0c2"
      sign={
        <>
          Prova <Count>{n + 1}</Count> di {DRAWS}
          {best > 0 && <span className={css.aside}>migliore {percentText(best / 100)}</span>}
        </>
      }
      error={error}
      onPointerDown={down}
      onPointerMove={draw}
      onPointerUp={lift}
      onPointerCancel={lift}
    >
      <Scene
        label={mark ? `Il tuo cerchio: ${percentText(mark.score / 100)}` : 'La tela dove disegnare un cerchio'}
        back={(high) => <Easel high={high} />}
      >
        {(high) => {
          const { top, bottom } = canvasOf(high)
          const middle = (top + bottom) / 2
          return (
            <>
              {phase === 'pronto' && (
                <g>
                  <text x="50" y={middle - 2} fontSize="8.4" fontWeight="900" textAnchor="middle" fill={INK} opacity=".75">
                    {small ? 'Più grande!' : 'Disegna un cerchio'}
                  </text>
                  <text x="50" y={middle + 8} fontSize="5.6" fontWeight="800" textAnchor="middle" fill={INK} opacity=".55">
                    {small ? 'Questa non conta: rifallo' : 'con un tratto solo'}
                  </text>
                </g>
              )}
              {live.length > 0 && <Brush stroke={live} color={color} />}
              {phase === 'disegna' && live.length > 0 && (
                <g transform={`translate(${live.at(-1)![0] / 10} ${live.at(-1)![1] / 10})`}>
                  <circle r="4.6" fill={color} stroke={INK} strokeWidth="1.2" />
                  <circle r="2" cx="-1" cy="-1" fill="#fff" opacity=".6" />
                </g>
              )}
              {mark && (
                <>
                  <Ideal mark={mark} />
                  <g transform={`translate(50 ${within(mark.y / 10, top + 34, bottom - 34)})`}>
                    <g className={css.pop}>
                      <text y="-4" className={css.say} fontSize="15" fill={YELLOW}>
                        {percentText(mark.score / 100)}
                      </text>
                      <text y="6" className={css.say} fontSize="6.6" fill="#fff">
                        {gradeOf(mark.score)}
                      </text>
                    </g>
                  </g>
                  {/* Le tre pagelle. */}
                  {(
                    [
                      ['Tondo', mark.round],
                      ['Regolare', mark.even],
                      ['Chiuso', mark.closed],
                    ] as const
                  ).map(([name, value], i) => (
                    <g key={name} transform={`translate(${20 + i * 30} ${bottom - 8})`}>
                      <text y="-1.6" fontSize="5" fontWeight="800" textAnchor="middle" fill={INK}>
                        {name}
                      </text>
                      <rect x="-12.5" y="0" width="25" height="4.4" rx="2.2" fill={INK} />
                      <rect x="-11.7" y=".8" width={Math.max(2.8, (23.4 * value) / 100)} height="2.8" rx="1.4" fill={tintOf(value)} />
                    </g>
                  ))}
                </>
              )}
              {/* Le tre prove, appoggiate sotto la tela, e il pittore che guarda. */}
              {Array.from({ length: DRAWS }, (_, i) => (
                <g key={i} transform={`translate(${15.5 + i * 29} ${high - LEDGE + 16})`}>
                  <Slot
                    stroke={strokes[i]}
                    mark={marks[i]}
                    color={color}
                    best={!!marks[i] && marks[i].score === best}
                    now={i === n && phase !== 'voto'}
                  />
                </g>
              ))}
              <g transform={`translate(93 ${high - 11})`}>
                <Buddy color={color} shape={shape} size={13} />
              </g>
            </>
          )
        }}
      </Scene>
    </Stage>
  )
}

/** Il cerchio migliore, con quello vero sopra. */
function Last({ move, color }: QuickLastProps<CircleData, CircleMove>) {
  const marks = marksOf(move)
  const best = marks.findIndex((mark) => mark?.score === bestOf(marks))
  const mark = marks[best]
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#fffaf0' }}>
      {mark ? (
        <g transform={`translate(60 42) scale(${350 / mark.r}) translate(${-mark.x / 10} ${-mark.y / 10})`}>
          <Brush stroke={move.strokes[best]!} color={color} wide={(3.4 * mark.r) / 350} />
          <Ideal mark={mark} />
        </g>
      ) : (
        <circle cx="60" cy="42" r="28" fill="none" stroke={INK} strokeWidth="2" strokeDasharray="4 5" opacity=".35" />
      )}
    </svg>
  )
}

/** Un disegno d'esempio per lo schemino. */
const Sample = ({ wave, open, children }: { wave: number; open: number; children?: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#fffaf0" />
    <Brush stroke={wobbly(wave, open, -1.2)} color="#74ccff" wide={6} />
    {children}
  </>
)
const Tag = ({ text, fill }: { text: string; fill: string }) => (
  <text x={SHEET / 20} y="57" className={css.say} fontSize="19" fill={fill}>
    {text}
  </text>
)
export const circleClient = makeQuick({
  id: 'cerchio',
  rules: circleRules,
  Play,
  Last,
  title: 'I cerchi migliori',
  detail(_data, move) {
    const all = marksOf(move).map((mark) => (mark ? percentText(mark.score / 100) : '–'))
    return all.length ? `prove: ${all.join(' · ')}` : 'nessun cerchio'
  },
  guide: [
    {
      text: 'Un tratto solo',
      art: (
        <Sample wave={0.01} open={2.2}>
          <Finger x={48} y={24} size={0.85} />
        </Sample>
      ),
    },
    {
      text: 'Tondo e chiuso',
      art: (
        <Sample wave={0.006} open={0}>
          <Tag text="97%" fill={MINT} />
        </Sample>
      ),
    },
    {
      text: 'Così vale poco',
      art: (
        <Sample wave={0.11} open={0.5}>
          <Tag text="68%" fill={CORAL} />
        </Sample>
      ),
    },
  ],
  retry: 'Riprova',
  tiebreak: 'A parità di percentuale contano anche le altre due prove.',
})
