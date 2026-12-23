import { memo, useId, type CSSProperties, type ReactNode, type Ref } from 'react'
import { ENDS, tileAt, type Flow, type Level, type Play, type Side, type Tile, type Tube } from '../../../../shared/pipes.ts'
import { INK, syrupOf, type SYRUPS } from './look.ts'
import css from './Board.module.css'

/*
 * La macchina delle granite: ogni casella è un quadrato di 100. Sopra c'è il serbatoio, sotto il bicchiere.
 * Lo sciroppo si muove con due numeri sul disegno: --tank (quanto ce n'è) e --fill (quanto è pieno l'ultimo tubo).
 */

/** Quanto spazio prendono il serbatoio e il bicchiere, in caselle. */
export const EXTRA = 1.9
const LINES: Record<Tube, string> = {
  dritto: 'M 50 0 L 50 100',
  piano: 'M 0 50 L 100 50',
  suDestra: 'M 50 0 A 50 50 0 0 0 100 50',
  giuDestra: 'M 100 50 A 50 50 0 0 0 50 100',
  giuSinistra: 'M 50 100 A 50 50 0 0 0 0 50',
  suSinistra: 'M 0 50 A 50 50 0 0 0 50 0',
}
const EDGE = [
  [50, 0],
  [100, 50],
  [50, 100],
  [0, 50],
] as const
/** Il riflesso sul vetro: una riga chiara di lato, che segue il tubo. */
const GLINTS: Record<Tube, string> = {
  dritto: 'M 39 0 L 39 100',
  piano: 'M 0 39 L 100 39',
  suDestra: 'M 39 0 A 61 61 0 0 0 100 61',
  giuDestra: 'M 100 39 A 61 61 0 0 0 39 100',
  giuSinistra: 'M 39 100 A 39 39 0 0 0 0 61',
  suSinistra: 'M 0 39 A 39 39 0 0 0 39 0',
}
const OUT = [
  [0, -16],
  [16, 0],
  [0, 16],
  [-16, 0],
] as const
/**
 * La strada dello sciroppo in una casella, nel verso in cui scorre. Comincia un po' prima del bordo:
 * così la punta tonda del liquido spunta dall'anello, invece di comparire già dentro al tubo.
 */
function streamOf({ from, to }: Pick<Flow, 'from' | 'to'>) {
  const [[x0, y0], [x1, y1], [dx, dy]] = [EDGE[from], EDGE[to], OUT[from]]
  const start = `M ${x0 + dx} ${y0 + dy} L ${x0} ${y0}`
  if ((from + to) % 2 === 0) return `${start} L ${x1} ${y1}`
  return `${start} A 50 50 0 0 ${(to - from + 4) % 4 === 1 ? 0 : 1} ${x1} ${y1}`
}

type Syrup = (typeof SYRUPS)[number]
/** Lo sciroppo dentro a un tubo: riempie giusto lo spazio fra i due vetri. */
function Stream({ flow, syrup, head, still, clip }: { flow: Flow; syrup: Syrup; head: boolean; still: boolean; clip: string }) {
  const d = streamOf(flow)
  const shape = { d, pathLength: 1, strokeLinecap: 'round', className: head ? css.head : undefined } as const
  return (
    <g clipPath={`url(#${clip})`} fill="none">
      <path {...shape} stroke={syrup.deep} strokeWidth={31} />
      <path {...shape} stroke={syrup.color} strokeWidth={23} />
      {!head && (
        <path
          d={d}
          stroke={syrup.light}
          strokeWidth={5}
          strokeLinecap="round"
          className={still ? css.bubbles : `${css.bubbles} ${css.running}`}
        />
      )}
    </g>
  )
}

/** Dove resta un angolo libero, per il segno del tubo speciale. */
const CORNER: Record<Tube, [number, number]> = {
  dritto: [15, 17],
  piano: [17, 15],
  suDestra: [21, 79],
  giuDestra: [21, 21],
  giuSinistra: [79, 21],
  suSinistra: [79, 79],
}
const BASE = { normal: '#5a4bc4', gelato: '#8fd6ff', frizzante: '#ffb866', fisso: '#8b85a8' }

const Pepper = () => (
  <>
    <rect x={4} y={4} width={92} height={92} rx={16} fill="#8c1f45" stroke={INK} strokeWidth={5} />
    <path
      d="M 66 30 C 84 42 78 74 46 82 C 34 85 22 82 18 76 C 40 74 44 60 46 46 C 47 34 56 25 66 30 Z"
      fill="#ff4b3e"
      stroke={INK}
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <path d="M 50 38 C 54 28 68 24 76 36 C 68 34 60 40 50 38 Z" fill="#57cc73" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
    <path d="M 66 28 C 66 20 70 16 76 15" fill="none" stroke={INK} strokeWidth={7} strokeLinecap="round" />
    <path d="M 58 50 C 58 62 52 69 44 73" fill="none" stroke="#ffb3a8" strokeWidth={5} strokeLinecap="round" />
  </>
)

function Mark({ kind, trait }: { kind: Tube; trait: Tile['trait'] }) {
  if (trait === 'fisso')
    return [15, 85].flatMap((x) =>
      [15, 85].map((y) => (
        <g key={`${x},${y}`} transform={`translate(${x} ${y})`}>
          <circle r={7} fill="#d8d4ea" stroke={INK} strokeWidth={3} />
          <path d="M -3.5 -3.5 L 3.5 3.5" stroke={INK} strokeWidth={2.6} />
        </g>
      )),
    )
  const [x, y] = CORNER[kind]
  if (trait === 'gelato')
    return (
      <g transform={`translate(${x} ${y})`} stroke="#ffffff" strokeWidth={4.5} strokeLinecap="round">
        <circle r={13} fill="#2f7fd0" stroke={INK} strokeWidth={3} />
        <path d="M 0 -8 L 0 8 M -7 -4 L 7 4 M -7 4 L 7 -4" />
      </g>
    )
  if (trait === 'frizzante')
    return (
      <g transform={`translate(${x} ${y})`}>
        <circle r={13} fill="#d9480f" stroke={INK} strokeWidth={3} />
        <path d="M -6 -6 L 0 0 L -6 6 M 1 -6 L 7 0 L 1 6" fill="none" stroke="#ffffff" strokeWidth={4} strokeLinejoin="round" />
      </g>
    )
  return null
}

/** Una casella scoperta: un tubo di vetro con gli anelli dorati, o un peperoncino. Lo sciroppo sta fra il vetro e gli anelli. */
const TileArt = ({ tile: { kind, trait }, children }: { tile: Tile; children?: ReactNode }) => {
  if (kind === 'peperoncino') return <Pepper />
  return (
    <>
      <rect x={4} y={4} width={92} height={92} rx={16} fill={BASE[trait ?? 'normal']} stroke={INK} strokeWidth={5} />
      <g fill="none">
        <path d={LINES[kind]} stroke={INK} strokeWidth={52} />
        <path d={LINES[kind]} stroke="#eaf3ff" strokeWidth={43} />
        <path d={LINES[kind]} stroke="#8fa3dd" strokeWidth={31} />
      </g>
      {children}
      <path d={GLINTS[kind]} fill="none" stroke="#ffffff" strokeWidth={5} opacity={0.6} />
      {ENDS[kind].map((side) => (
        <Ring key={side} side={side} />
      ))}
      <Mark kind={kind} trait={trait} />
    </>
  )
}
/** L'anello che tiene fermo un tubo al bordo della casella. */
const Ring = ({ side }: { side: Side }) => (
  <g transform={`rotate(${side * 90} 50 50)`}>
    <rect x={21} y={1.5} width={58} height={14} rx={4} fill="#ffc94d" stroke={INK} strokeWidth={4} />
    <path d="M 28 6 L 60 6" stroke="#fff0b8" strokeWidth={3} strokeLinecap="round" />
  </g>
)

/** Il serbatoio: finché si aspetta si riempie, poi lo sciroppo scende dal collo, largo come i tubi. */
const Tank = ({ x, syrup, pouring, clip }: { x: number; syrup: Syrup; pouring: boolean; clip: string }) => (
  <g transform={`translate(${x} 0)`}>
    <path d="M 50 -24 L 50 6" stroke={INK} strokeWidth={52} />
    <path d="M 50 -24 L 50 6" stroke="#eaf3ff" strokeWidth={43} />
    <path d="M 50 -24 L 50 6" stroke="#8fa3dd" strokeWidth={31} />
    {pouring && (
      <>
        <path d="M 50 -24 L 50 6" stroke={syrup.deep} strokeWidth={31} />
        <path d="M 50 -24 L 50 6" stroke={syrup.color} strokeWidth={23} />
      </>
    )}
    <rect x={2} y={-84} width={96} height={62} rx={15} fill="#eaf3ff" stroke={INK} strokeWidth={5} />
    <g clipPath={`url(#${clip})`}>
      <rect x={8} y={-78} width={84} height={50} fill="#8fa3dd" />
      <g className={css.tank}>
        <path d="M 8 -78 Q 18.5 -83 29 -78 T 50 -78 T 71 -78 T 92 -78 L 92 -20 L 8 -20 Z" fill={syrup.color} />
        <path d="M 8 -78 Q 18.5 -83 29 -78 T 50 -78 T 71 -78 T 92 -78" fill="none" stroke={syrup.light} strokeWidth={4} />
      </g>
    </g>
    <path d="M 18 -70 L 18 -44" stroke="#ffffff" strokeWidth={6} strokeLinecap="round" opacity={0.75} />
    <rect x={14} y={-93} width={72} height={13} rx={5} fill="#ff8270" stroke={INK} strokeWidth={5} />
    <rect x={21} y={-27} width={58} height={13} rx={4} fill="#ffc94d" stroke={INK} strokeWidth={4} />
  </g>
)

/** Il bicchiere: il getto cade dal beccuccio, il livello sale dal fondo, e in cima spunta la neve della granita. */
const Cup = ({ x, y, syrup, full, still, clip }: { x: number; y: number; syrup: Syrup; full: boolean; still: boolean; clip: string }) => (
  <g transform={`translate(${x} ${y})`} className={full ? css.full : undefined}>
    <path d="M 76 16 L 67 60" stroke={INK} strokeWidth={13} strokeLinecap="round" />
    <path d="M 76 16 L 67 60" stroke="#ff8270" strokeWidth={6} strokeLinecap="round" />
    <path d="M 15 32 L 85 32 L 77 86 Q 76 91 70 91 L 30 91 Q 24 91 23 86 Z" fill="#c9d6f7" />
    <g clipPath={`url(#${clip})`}>
      <g className={css.liquid}>
        <path d="M 0 36 Q 12.5 31 25 36 T 50 36 T 75 36 T 100 36 L 100 100 L 0 100 Z" fill={syrup.color} />
        <path d="M 0 36 Q 12.5 31 25 36 T 50 36 T 75 36 T 100 36" fill="none" stroke={syrup.light} strokeWidth={4} />
      </g>
    </g>
    {full && !still && (
      <g className={css.jet}>
        <path d="M 50 6 L 50 86" stroke={syrup.deep} strokeWidth={16} strokeLinecap="round" />
        <path d="M 50 6 L 50 86" stroke={syrup.color} strokeWidth={10} strokeLinecap="round" />
      </g>
    )}
    <path
      d="M 17 35 Q 22 19 37 23 Q 50 11 63 23 Q 78 19 83 35 Z"
      fill={syrup.light}
      stroke={INK}
      strokeWidth={4}
      strokeLinejoin="round"
      className={css.snow}
    />
    <path
      d="M 15 32 L 85 32 L 77 86 Q 76 91 70 91 L 30 91 Q 24 91 23 86 Z"
      fill="none"
      stroke={INK}
      strokeWidth={5}
      strokeLinejoin="round"
    />
    <path d="M 24 42 L 29 76" stroke="#ffffff" strokeWidth={5} strokeLinecap="round" opacity={0.7} />
    <circle cx={41} cy={56} r={4.5} fill={INK} />
    <circle cx={61} cy={56} r={4.5} fill={INK} />
    <path
      d={full ? 'M 42 65 Q 51 77 60 65 Z' : 'M 45 68 Q 51 71 57 68'}
      fill={full ? INK : 'none'}
      stroke={INK}
      strokeWidth={4}
      strokeLinecap="round"
    />
    <path d="M 24 -4 L 76 -4 L 64 11 L 36 11 Z" fill="#ffc94d" stroke={INK} strokeWidth={4} strokeLinejoin="round" />
  </g>
)

/** Lo schizzo dove lo sciroppo è uscito, verso un lato. */
function Spill({ x, y, side, color, hot }: { x: number; y: number; side: Side; color: string; hot: boolean }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <g className={css.spill} transform={`rotate(${side * 90 + 180})`}>
        <path
          d="M -30 -4 C -44 10 -30 26 -20 18 C -18 40 0 42 4 22 C 14 38 32 28 24 12 C 40 14 40 -6 28 -6 C 14 -14 -14 -14 -30 -4 Z"
          fill={hot ? '#ff4b3e' : color}
          stroke={INK}
          strokeWidth={5}
          strokeLinejoin="round"
        />
        {[
          [-38, 34, 6],
          [6, 52, 8],
          [40, 32, 5],
        ].map(([cx, cy, r]) => (
          <circle key={cx} cx={cx} cy={cy} r={r} fill={hot ? '#ffc94d' : color} stroke={INK} strokeWidth={4} />
        ))}
      </g>
    </g>
  )
}

type Props = {
  level: Level
  play: Play
  /** Il numero del livello, per il gusto. */
  n: number
  /** Il lato di una casella, in pixel. */
  cell: number
  selected?: number | null
  /** La casella che si sta trascinando, e quella su cui cadrebbe. */
  dragged?: number | null
  over?: number | null
  /** Quanto resta nel serbatoio e quanto è pieno l'ultimo tubo, per i disegni fermi. */
  still?: { tank: number; fill: number }
  svg?: Ref<SVGSVGElement>
  /** Il tubo che segue il dito: lo muove chi gioca. */
  ghost?: Ref<SVGGElement>
  label: string
}

export const Board = memo(function Board({
  level,
  play,
  n,
  cell,
  selected = null,
  dragged = null,
  over = null,
  still,
  svg,
  ghost,
  label,
}: Props) {
  const { rows, cols, from, to } = level
  const syrup = syrupOf(n)
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const at = (i: number) => ({ x: (i % cols) * 100, y: Math.floor(i / cols) * 100 })
  const place = (i: number): CSSProperties => ({ transform: `translate(${at(i).x}px, ${at(i).y}px)` })
  const seats = new Map(play.tiles.map((tile, i) => [tile, i]))
  const end = play.over
  const full = end?.why === 'pieno'
  const spill = end && !full ? (end.cell === null ? { x: from * 100 + 50, y: 0 } : exitPoint(at(end.cell), end.side)) : null
  return (
    <svg
      ref={svg}
      className={css.board}
      width={cols * cell}
      height={(rows + EXTRA) * cell}
      viewBox={`0 -95 ${cols * 100} ${(rows + EXTRA) * 100}`}
      style={still && ({ '--tank': still.tank, '--fill': still.fill } as CSSProperties)}
      role="img"
      aria-label={label}
    >
      <rect x={-5} y={-5} width={cols * 100 + 10} height={rows * 100 + 10} rx={20} fill="#2b1f66" stroke={INK} strokeWidth={6} />
      <defs>
        <clipPath id={`cell${id}`}>
          <rect width={100} height={100} />
        </clipPath>
        <clipPath id={`tank${id}`}>
          <rect x={8} y={-78} width={84} height={50} rx={9} />
        </clipPath>
        <clipPath id={`cup${id}`}>
          <path d="M 17 32 L 83 32 L 75 86 Q 74 89 70 89 L 30 89 Q 26 89 25 86 Z" />
        </clipPath>
      </defs>
      <Tank x={from * 100} syrup={syrup} pouring={play.flow.length > 0 || end?.cell === null} clip={`tank${id}`} />
      <Cup x={to * 100} y={rows * 100} syrup={syrup} full={full} still={!!still} clip={`cup${id}`} />
      {level.tiles.map((tile, i) => {
        const seat = seats.get(i)!
        const flow = play.flow.find((f) => f.cell === seat)
        return (
          <g key={i} className={css.tile} style={place(seat)} opacity={seat === dragged ? 0.3 : 1}>
            <TileArt tile={tile}>
              {flow && (
                <Stream flow={flow} syrup={syrup} head={flow === play.flow.at(-1) && !end} still={!!still || !!end} clip={`cell${id}`} />
              )}
            </TileArt>
          </g>
        )
      })}
      {level.covered.map((i) => (
        <g key={i} transform={`translate(${at(i).x} ${at(i).y})`}>
          <g className={play.covered[i] ? css.cover : `${css.cover} ${css.open}`}>
            <rect x={4} y={4} width={92} height={92} rx={16} fill="#a79ee6" stroke={INK} strokeWidth={5} />
            <rect x={16} y={16} width={68} height={68} rx={10} fill="#8f84d8" />
            <path
              d="M 37 40 C 37 24 63 24 63 40 C 63 51 50 50 50 61"
              fill="none"
              stroke="#fff6df"
              strokeWidth={9}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx={50} cy={74} r={5.5} fill="#fff6df" />
          </g>
        </g>
      ))}
      {[selected, over].map(
        (i, k) =>
          i !== null && (
            <rect
              key={k}
              x={at(i).x + 3}
              y={at(i).y + 3}
              width={94}
              height={94}
              rx={17}
              fill="none"
              stroke={k ? '#7bd88f' : '#ffd43b'}
              strokeWidth={9}
              className={k ? undefined : css.chosen}
            />
          ),
      )}
      {spill && <Spill {...spill} side={end!.side} color={syrup.color} hot={end!.why === 'peperoncino'} />}
      <g ref={ghost} className={css.ghost}>
        {dragged !== null && <TileArt tile={tileAt(level, play, dragged)} />}
      </g>
    </svg>
  )
})

const exitPoint = ({ x, y }: { x: number; y: number }, side: Side) => ({ x: x + EDGE[side][0], y: y + EDGE[side][1] })
