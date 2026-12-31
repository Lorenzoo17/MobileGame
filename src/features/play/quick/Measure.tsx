import { useEffect, useRef, useState } from 'react'
import {
  LOOK_AT_MS,
  measureRules,
  MEASURES,
  missBy,
  SHEET,
  type Kind,
  type Mark,
  type MeasureData,
  type MeasureMove,
} from '../../../../shared/quick/measure.ts'
import { play } from '../../../audio/engine.ts'
import { percentText } from '../games/words.ts'
import {
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  MINT,
  Scene,
  Stage,
  useDrag,
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Easel } from './decor.tsx'
import css from './Quick.module.css'

/** Un attimo di attesa prima che la figura compaia, e quanto si guarda il confronto alla fine. */
const READY_MS = 700
const COMPARE_MS = 1_700
const COLORS: Record<Kind, string> = { riga: '#ff5a5f', cerchio: YELLOW, rettangolo: '#74ccff', angolo: MINT }
type Size = readonly [a: number, b: number]
/** Da quanto si parte: sempre piccolo. */
const START: Record<Kind, Size> = { riga: [60, 0], cerchio: [60, 0], rettangolo: [60, 60], angolo: [6, 0] }
/** I punti fermi delle figure da rifare. */
const LEFT = 90
const LOW = 910
const ARM = 400
const CORNER = [430, 640] as const

/** Una figura intorno a un punto; hollow: solo il contorno, per il confronto. */
function Shape({ kind, size: [a, b], hollow }: { kind: Kind; size: Size; hollow?: boolean }) {
  const look = hollow
    ? { fill: 'none', stroke: INK, strokeWidth: 9, strokeDasharray: '26 20' }
    : { fill: COLORS[kind], stroke: INK, strokeWidth: 12 }
  if (kind === 'cerchio') return <circle r={a / 2} {...look} />
  if (kind === 'rettangolo') return <rect x={0} y={-b} width={a} height={b} rx="6" strokeLinejoin="round" {...look} />
  if (kind === 'riga')
    return hollow ? (
      <path d={`M0-34V34M${a}-34V34M0 0H${a}`} {...look} />
    ) : (
      <>
        <path d={`M0 0H${a}`} stroke={INK} strokeWidth="50" strokeLinecap="butt" />
        <path d={`M12 0H${Math.max(13, a - 12)}`} stroke={COLORS.riga} strokeWidth="28" />
      </>
    )
  const turn = (-a * Math.PI) / 180
  const [x, y] = [Math.cos(turn), Math.sin(turn)]
  const arc = (r: number) => `M0 0L${r} 0A${r} ${r} 0 ${a > 180 ? 1 : 0} 0 ${x * r} ${y * r}z`
  return hollow ? (
    <path d={`M0 0L${x * ARM * 1.1} ${y * ARM * 1.1}`} {...look} />
  ) : (
    <>
      <path d={arc(ARM * 0.55)} fill={COLORS.angolo} stroke={INK} strokeWidth="9" strokeLinejoin="round" />
      <path
        d={`M${ARM} 0H0L${x * ARM} ${y * ARM}`}
        fill="none"
        stroke={INK}
        strokeWidth="22"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </>
  )
}
/** Dove sta l'origine della figura quando la si guarda: al centro del foglio. */
const Shown = ({ mark: { kind, a, b, turn } }: { mark: Mark }) => {
  const [x, y] = kind === 'riga' ? [-a / 2, 0] : kind === 'rettangolo' ? [-a / 2, b / 2] : kind === 'angolo' ? [-60, 80] : [0, 0]
  return (
    <g transform={`translate(500 500) rotate(${turn}) translate(${x} ${y})`}>
      <Shape kind={kind} size={[a, b]} />
    </g>
  )
}
const anchorOf = (kind: Kind) =>
  kind === 'riga' ? [LEFT, 500] : kind === 'rettangolo' ? [LEFT, LOW] : kind === 'angolo' ? CORNER : [500, 500]
/** Dove sta la maniglia, dal punto fermo. */
function gripOf(kind: Kind, [a, b]: Size): [number, number] {
  if (kind === 'riga') return [a, 0]
  if (kind === 'cerchio') return [a / 2, 0]
  if (kind === 'rettangolo') return [a, -b]
  return [Math.cos((a * Math.PI) / 180) * ARM, -Math.sin((a * Math.PI) / 180) * ARM]
}
const LONGEST = SHEET - 2 * LEFT
function sizeAt(kind: Kind, [x, y]: readonly [number, number]): Size {
  if (kind === 'riga') return [within(x, 20, LONGEST), 0]
  if (kind === 'cerchio') return [within(2 * Math.hypot(x, y), 20, SHEET - 60), 0]
  if (kind === 'rettangolo') return [within(x, 20, LONGEST), within(-y, 20, LONGEST)]
  const angle = (Math.atan2(-y, x) * 180) / Math.PI
  return [within(angle < -90 ? 180 : angle, 2, 180), 0]
}
const Grip = ({ at: [x, y] }: { at: readonly [number, number] }) => (
  <g transform={`translate(${x} ${y})`}>
    <circle r="62" fill={INK} opacity=".16" />
    <circle r="34" fill="#fff" stroke={INK} strokeWidth="12" />
  </g>
)

type Phase = 'pronti' | 'guarda' | 'rifai' | 'confronta'
function Play({ data, save, finish, error }: QuickPlayProps<MeasureData, MeasureMove>) {
  const [sizes, setSizes] = useState<[number, number][]>([])
  const [phase, setPhase] = useState<Phase>('pronti')
  const [touched, setTouched] = useState(false)
  const n = Math.min(MEASURES - 1, phase === 'confronta' ? sizes.length - 1 : sizes.length)
  const mark = data.marks[n]!
  const { kind } = mark
  const [size, setSize] = useState<Size>(START[kind])
  const grip = useRef(gripOf(kind, START[kind]))
  const paper = useRef<SVGSVGElement>(null)

  useEffect(() => {
    if (phase !== 'pronti' && phase !== 'guarda') return
    const next = setTimeout(
      () => {
        if (phase === 'pronti') play('quick.show')
        setPhase(phase === 'pronti' ? 'guarda' : 'rifai')
      },
      phase === 'pronti' ? READY_MS : LOOK_AT_MS,
    )
    return () => clearTimeout(next)
  }, [phase])

  const drag = useDrag((dx, dy) => {
    const svg = paper.current
    if (phase !== 'rifai' || !svg || (!dx && !dy)) return
    // La maniglia fa la stessa strada del dito.
    const unit = (SHEET * (svg.parentElement!.parentElement!.clientWidth || 1)) / Math.min(svg.clientWidth, svg.clientHeight)
    const [x, y] = grip.current
    const next = sizeAt(kind, [x + dx * unit, y + dy * unit])
    // Oltre il bordo il dito continua a contare, così tornando indietro non c'è un vuoto lungo.
    grip.current = kind === 'angolo' ? turned([x + dx * unit, y + dy * unit]) : gripOf(kind, next)
    setTouched(true)
    setSize(next)
  })
  const confirm = () => {
    if (phase !== 'rifai' || !touched) return
    const done: [number, number] = [Math.round(size[0]), Math.round(size[1])]
    const next = [...sizes, done]
    const miss = missBy(mark, done)
    play(miss < 15 ? 'quick.good' : 'quick.bad', { n: Math.max(0, 9 - Math.floor(miss)) })
    setSizes(next)
    setPhase('confronta')
    save({ sizes: next })
    if (next.length === MEASURES) return finish({ sizes: next })
    setTimeout(() => {
      const kindAfter = data.marks[next.length]!.kind
      setTouched(false)
      setSize(START[kindAfter])
      grip.current = gripOf(kindAfter, START[kindAfter])
      setPhase('pronti')
    }, COMPARE_MS)
  }
  const [ax, ay] = anchorOf(kind)
  const over = sizes.length === MEASURES
  return (
    <Stage
      sky="#3a5fd0"
      sign={
        <>
          Figura <Count>{n + 1}</Count> di {MEASURES}
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
      {...drag}
    >
      <Scene label="" back={(high) => <Fair high={high} tents="#4a72e8" ground="#27409c" floor={30} />} />
      <div className={css.paper}>
        <svg
          ref={paper}
          viewBox={`0 0 ${SHEET} ${SHEET}`}
          role="img"
          aria-label={phase === 'guarda' ? 'Guarda la misura' : 'Rifai la misura'}
        >
          <Easel size={SHEET} />
          {phase === 'pronti' && (
            <text x="500" y="530" className={css.mark} fill="#fff">
              Pronti…
            </text>
          )}
          {phase === 'guarda' && <Shown mark={mark} />}
          {(phase === 'rifai' || phase === 'confronta') && (
            <g transform={`translate(${ax} ${ay})`}>
              <Shape kind={kind} size={size} />
              {phase === 'rifai' && <Grip at={gripOf(kind, size)} />}
              {phase === 'confronta' && <Shape kind={kind} size={[mark.a, mark.b]} hollow />}
            </g>
          )}
          {phase === 'confronta' && (
            <text x="500" y="140" className={css.mark} fill={YELLOW}>
              {percentText(missBy(mark, sizes[n]!))} di errore
            </text>
          )}
        </svg>
      </div>
      <button
        type="button"
        className={css.done}
        disabled={phase !== 'rifai' || !touched}
        data-sound="none"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={confirm}
      >
        {phase === 'pronti' || phase === 'guarda' ? 'Guarda bene…' : touched ? 'Fatto' : 'Trascina il pallino'}
      </button>
    </Stage>
  )
}
/** Il dito dell'angolo resta sul giro: conta solo dove punta, sopra la riga ferma. */
function turned([x, y]: readonly [number, number]): [number, number] {
  const far = Math.hypot(x, y) || 1
  const [cx, cy] = [(x / far) * ARM, (y / far) * ARM]
  return cy > 0 ? [cx < 0 ? -ARM : ARM, 0] : [cx, cy]
}

function Last({ data, move }: QuickLastProps<MeasureData, MeasureMove>) {
  return (
    <svg viewBox="0 0 1500 1000" style={{ background: '#3a5fd0' }}>
      {data.marks.map((mark, i) => {
        const [x, y] = anchorOf(mark.kind)
        const size = move.sizes[i]
        return (
          <g key={i} transform={`translate(${(i % 3) * 490 + (i > 2 ? 265 : 20)} ${i > 2 ? 510 : 20}) scale(.47)`}>
            <rect width={SHEET} height={SHEET} rx="50" fill="#fffaf0" stroke="#c98b52" strokeWidth="22" />
            <g transform={`translate(${x} ${y})`}>
              {size && <Shape kind={mark.kind} size={size} />}
              <Shape kind={mark.kind} size={[mark.a, mark.b]} hollow />
            </g>
          </g>
        )
      })}
    </svg>
  )
}

const Sheet = ({ children }: { children: React.ReactNode }) => (
  <g transform="scale(.1)">
    <rect width="1000" height="1000" fill="#fffaf0" stroke="#c98b52" strokeWidth="60" />
    {children}
  </g>
)
export const measureClient = makeQuick({
  id: 'misura',
  rules: measureRules,
  Play,
  Last,
  title: 'Le cinque misure',
  detail: (data, { sizes }) =>
    sizes.length ? `migliore ${percentText(Math.min(...sizes.map((size, i) => missBy(data.marks[i]!, size))))}` : '',
  guide: [
    {
      text: 'Guarda',
      art: (
        <Sheet>
          <Shown mark={{ kind: 'riga', a: 700, b: 0, turn: -20 }} />
        </Sheet>
      ),
    },
    {
      text: 'Rifalla uguale',
      art: (
        <>
          <Sheet>
            <g transform="translate(110 420)">
              <Shape kind="riga" size={[420, 0]} />
              <Grip at={[420, 0]} />
            </g>
          </Sheet>
          <path d="M66 42h20m-7-7l7 7-7 7" fill="none" stroke={INK} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          <Finger x={54} y={50} size={0.9} />
        </>
      ),
    },
    {
      text: 'Cerchi e angoli',
      art: (
        <Sheet>
          <g transform="translate(290 310)">
            <Shape kind="cerchio" size={[380, 0]} />
          </g>
          <g transform="translate(420 880) scale(1.05)">
            <Shape kind="angolo" size={[55, 0]} />
          </g>
        </Sheet>
      ),
    },
  ],
  retry: 'Riprova con altre misure',
  tiebreak: 'A parità di errore vince chi ha la misura migliore.',
})
