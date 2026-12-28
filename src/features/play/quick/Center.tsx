import { useRef, useState } from 'react'
import { centerRules, PAPER, percentOf, SHAPES, type CenterData, type CenterMove, type Shape } from '../../../../shared/quick/center.ts'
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
import css from './Quick.module.css'

/** Quanto si guarda dov'era il centro. */
const LOOK_MS = 1_500
const START: [number, number] = [120, 880]
const COLORS = ['#ff8270', '#ffd43b', '#74ccff', '#4be0b0', '#ffa6d5']

/** Una figura intorno allo zero. */
function outline({ kind, w, h }: Shape) {
  const points = (n: number, r: (i: number) => number) =>
    `M${Array.from({ length: n }, (_, i) => {
      const a = (2 * Math.PI * i) / n - Math.PI / 2
      return `${Math.cos(a) * r(i) * (w / 2)} ${Math.sin(a) * r(i) * (h / 2)}`
    }).join('L')}z`
  if (kind === 'stella') return points(10, (i) => (i % 2 ? 0.5 : 1))
  if (kind === 'esagono') return points(6, () => 1)
  if (kind === 'rombo') return points(4, () => 1)
  if (kind === 'cerchio' || kind === 'ovale') return `M${-w / 2} 0a${w / 2} ${h / 2} 0 1 0 ${w} 0a${w / 2} ${h / 2} 0 1 0 ${-w} 0z`
  return `M${-w / 2} ${-h / 2}h${w}v${h}h${-w}z`
}
const Figure = ({ shape, color }: { shape: Shape; color: string }) => (
  <path
    d={outline(shape)}
    transform={`translate(${shape.x} ${shape.y}) rotate(${shape.turn})`}
    fill={color}
    stroke={INK}
    strokeWidth="12"
    strokeLinejoin="round"
  />
)
const Aim = ({ x, y, size = 1, color = INK }: { x: number; y: number; size?: number; color?: string }) => (
  <g transform={`translate(${x} ${y}) scale(${size})`} fill="none" strokeLinecap="round">
    <g stroke="#fff" strokeWidth="18">
      <circle r="52" />
      <path d="M0-84V-22M0 84V22M-84 0H-22M84 0H22" />
    </g>
    <g stroke={color} strokeWidth="8">
      <circle r="52" />
      <path d="M0-84V-22M0 84V22M-84 0H-22M84 0H22" />
    </g>
    <circle r="7" fill={color} stroke="#fff" strokeWidth="3" />
  </g>
)
const Truth = ({ shape }: { shape: Shape }) => <circle cx={shape.x} cy={shape.y} r="17" fill={MINT} stroke={INK} strokeWidth="8" />

function Play({ data, save, finish, error }: QuickPlayProps<CenterData, CenterMove>) {
  const [points, setPoints] = useState<[number, number][]>([])
  const [aim, setAim] = useState(START)
  const [looking, setLooking] = useState(false)
  const [touched, setTouched] = useState(false)
  const paper = useRef<SVGSVGElement>(null)
  const n = Math.min(SHAPES - 1, looking ? points.length - 1 : points.length)
  const shape = data.shapes[n]!
  const drag = useDrag((dx, dy) => {
    const svg = paper.current
    if (looking || !svg || (!dx && !dy)) return
    // Il mirino fa la stessa strada del dito.
    const unit = (PAPER * (svg.parentElement!.parentElement!.clientWidth || 1)) / Math.min(svg.clientWidth, svg.clientHeight)
    setTouched(true)
    setAim(([x, y]) => [within(x + dx * unit, 0, PAPER), within(y + dy * unit, 0, PAPER)])
  })
  const confirm = () => {
    if (looking || !touched || points.length >= SHAPES) return
    const point: [number, number] = [Math.round(aim[0]), Math.round(aim[1])]
    const next = [...points, point]
    const percent = percentOf(shape, point)
    play(percent > 50 ? 'quick.good' : 'quick.bad', { n: Math.floor(percent / 10) })
    setPoints(next)
    setLooking(true)
    save({ points: next })
    if (next.length === SHAPES) return finish({ points: next })
    setTimeout(() => {
      setLooking(false)
      setTouched(false)
      setAim(START)
    }, LOOK_MS)
  }
  const over = points.length === SHAPES
  return (
    <Stage
      sky="#4a3a94"
      sign={
        <>
          Figura <Count>{n + 1}</Count> di {SHAPES}
        </>
      }
      over={over ? 'Finito!' : null}
      error={error}
      {...drag}
    >
      <Scene label="" back={(high) => <Fair high={high} tents="#5a49a8" ground="#33276d" floor={30} />} />
      <div className={css.paper}>
        <svg ref={paper} viewBox={`0 0 ${PAPER} ${PAPER}`} role="img" aria-label="Metti il mirino al centro della figura">
          <rect width={PAPER} height={PAPER} rx="50" fill="#fff4e0" />
          <Figure shape={shape} color={COLORS[n]!} />
          {looking && (
            <>
              <path d={`M${aim[0]} ${aim[1]}L${shape.x} ${shape.y}`} stroke={INK} strokeWidth="8" />
              <Truth shape={shape} />
            </>
          )}
          <Aim x={aim[0]} y={aim[1]} />
          {looking && (
            <text x={PAPER / 2} y={shape.y > PAPER / 2 ? 130 : PAPER - 60} className={css.mark} fill={YELLOW}>
              {percentText(percentOf(shape, points[n]!))}
            </text>
          )}
        </svg>
      </div>
      <button
        type="button"
        className={css.done}
        disabled={looking || !touched}
        data-sound="none"
        onPointerDown={(e) => e.stopPropagation()}
        onClick={confirm}
      >
        {touched || looking ? 'Fatto' : 'Trascina il mirino'}
      </button>
    </Stage>
  )
}

function Last({ data, move, color }: QuickLastProps<CenterData, CenterMove>) {
  return (
    <svg viewBox="0 0 1500 1000" style={{ background: '#4a3a94' }}>
      {data.shapes.map((shape, i) => (
        <g key={i} transform={`translate(${(i % 3) * 490 + (i > 2 ? 265 : 20)} ${i > 2 ? 510 : 20}) scale(.47)`}>
          <rect width={PAPER} height={PAPER} rx="60" fill="#fff4e0" />
          <Figure shape={shape} color={COLORS[i]!} />
          <Truth shape={shape} />
          {move.points[i] && (
            <Aim
              x={move.points[i][0]}
              y={move.points[i][1]}
              size={1.1}
              color={color === '#ffffff' ? INK : `color-mix(in oklab, ${color}, ${INK} 45%)`}
            />
          )}
        </g>
      ))}
    </svg>
  )
}

const SAMPLE: Shape = { kind: 'rettangolo', x: 500, y: 480, w: 620, h: 340, turn: -18 }
const Sheet = ({ aim, truth }: { aim: [number, number]; truth?: boolean }) => (
  <g transform="scale(.1)">
    <rect width="1000" height="1000" fill="#fff4e0" />
    <Figure shape={SAMPLE} color="#74ccff" />
    {truth && <Truth shape={SAMPLE} />}
    <Aim x={aim[0]} y={aim[1]} size={1.5} />
  </g>
)
export const centerClient = makeQuick({
  id: 'centro',
  rules: centerRules,
  Play,
  Last,
  title: 'Le cinque mire',
  detail: (data, { points }) =>
    points.length ? `migliore ${percentText(Math.max(...points.map((point, i) => percentOf(data.shapes[i]!, point))))}` : '',
  guide: [
    {
      text: 'Trascina',
      art: (
        <>
          <Sheet aim={[250, 750]} />
          <Finger x={66} y={62} size={0.9} />
        </>
      ),
    },
    { text: 'Mettilo al centro', art: <Sheet aim={[500, 480]} /> },
    {
      text: 'Premi Fatto',
      art: (
        <>
          <rect width="100" height="100" fill="#4a3a94" />
          <rect x="10" y="26" width="80" height="34" rx="12" fill={YELLOW} />
          <text x="50" y="50" fontSize="19" fontWeight="900" textAnchor="middle" fill={INK}>
            Fatto
          </text>
          <Finger x={68} y={56} size={0.9} />
        </>
      ),
    },
  ],
  retry: 'Riprova con altre figure',
  tiebreak: 'A parità di percentuale vince chi ha la mira migliore in una figura.',
})
