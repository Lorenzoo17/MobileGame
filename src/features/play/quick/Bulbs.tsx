import { useRef, useState } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  beginBulbs,
  BLUE_FROM,
  BULB_TICKS,
  bulbsRules,
  CELLS,
  codeOf,
  COLS,
  HOLD,
  PINK_FROM,
  playBulbs,
  pressBulb,
  releaseBulb,
  ROWS,
  stepBulbs,
  type Bulb,
  type BulbsData,
  type BulbsMove,
  type Kind,
} from '../../../../shared/quick/bulbs.ts'
import { play } from '../../../audio/engine.ts'
import { Buddy } from '../fair/Buddy.tsx'
import {
  Count,
  Fair,
  Finger,
  INK,
  makeQuick,
  Scene,
  spotOf,
  Stage,
  useTicks,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import css from './Quick.module.css'

/** Quanto è larga una casella, e da dove comincia la prima. */
const CELL = 23
const SIDE = (100 - CELL * COLS) / 2
/** L'insegna sta in fondo, sotto i pollici; sopra c'è il letto. */
const boardOf = (high: number) => high - CELL * ROWS - 8
const centre = (cell: number) => [SIDE + CELL * ((cell % COLS) + 0.5), CELL * (Math.floor(cell / COLS) + 0.5)] as const
/** Da quante accese in su chi dorme si lamenta. */
const WORRY = 10

const GLASS: Record<Kind, string> = { 0: '#ffd43b', 1: '#ff6fb5', 2: '#45c8ff' }
const GLOW: Record<Kind, string> = { 0: '#ffe98a', 1: '#ffb3da', 2: '#a8e6ff' }
/** Una lampadina dell'insegna, larga circa 19. */
function Lamp({ bulb: { on, kind, left }, ring }: { bulb: Pick<Bulb, 'on' | 'kind' | 'left'>; ring?: React.Ref<SVGCircleElement> }) {
  if (!on)
    return (
      <g stroke={INK} strokeWidth="1">
        <circle r="9.4" fill="#2a1d66" />
        <circle r="7.4" fill="#5a4a9c" />
        <path d="M-4.4-2.4Q-3.4-5-1-5.4" fill="none" stroke="#8d7dd0" strokeWidth="1.4" strokeLinecap="round" />
        <path d="M-2.4 1.4l1.2-2.4 1.2 2.4 1.2-2.4 1.2 2.4" fill="none" stroke="#3a2c7c" strokeLinejoin="round" />
      </g>
    )
  return (
    <g>
      <circle r="11.4" fill={GLOW[kind]} opacity=".45" />
      <circle r="9.4" fill="#fff" stroke={INK} strokeWidth="1" />
      <circle r="7.6" fill={GLASS[kind]} />
      <path d="M-4.6-2.4Q-3.4-5-1-5.6" fill="none" stroke="#fff" strokeWidth="1.5" strokeLinecap="round" />
      {kind === 0 && <path d="M-2.6 2l1.3-3 1.3 3 1.3-3 1.3 3" fill="none" stroke="#e08a00" strokeWidth="1.1" strokeLinejoin="round" />}
      {kind === 1 && (
        <text y="3.4" fontSize="9.6" fontWeight="900" textAnchor="middle" fill={INK}>
          {left}
        </text>
      )}
      {kind === 2 && (
        <>
          <text y="1.7" fontSize="4.7" fontWeight="900" textAnchor="middle" fill={INK}>
            TIENI
          </text>
          <circle ref={ring} r="9.4" fill="none" stroke={INK} strokeWidth="2.6" strokeDasharray="0 60" transform="rotate(-90)" />
        </>
      )}
    </g>
  )
}

/** Chi gioca, a letto sopra l'insegna: con troppa luce non dorme. Il letto è largo 50 e sta su (0, 0). */
function Bed({ color, shape, awake }: { color: string; shape: AvatarShape; awake: boolean }) {
  return (
    <g stroke={INK} strokeWidth="1.1" strokeLinejoin="round" strokeLinecap="round">
      <path d="M-26 0V-20M26 0V-13" strokeWidth="4.4" />
      <path d="M-26 0V-20M26 0V-13" stroke="#a5683a" strokeWidth="2.4" />
      <circle cx="-26" cy="-21.4" r="2.4" fill={YELLOW} />
      <circle cx="26" cy="-14.4" r="2.4" fill={YELLOW} />
      <rect x="-26" y="-8" width="52" height="6" rx="2" fill="#fff4e0" />
      <rect x="-24" y="-13" width="18" height="6.6" rx="3" fill="#fff" />
      <g transform={`translate(-13 -14) rotate(${awake ? 0 : -14})`}>
        <Buddy color={color} shape={shape} size={16} edge={0.6} />
        {/* Finché la luce è poca dorme, con la mascherina. */}
        {!awake && (
          <>
            <path d="M-7.4-3.4Q0-5 7.4-3.4Q7.8 1.6 4 1.8 1.4 1.8 0 .2-1.4 1.8-4 1.8-7.8 1.6-7.4-3.4z" fill="#ff8270" />
            <path d="M-5-1.4q1.5 1.6 3 0M2-1.4q1.5 1.6 3 0" fill="none" strokeWidth="1" />
          </>
        )}
        <path d="M-7-5.6Q-3-13.4 3-12.6 9.6-12.4 11.6-6.6 7-9 6.6-5.4 0-8-7-5.6z" fill="#7a5cff" />
        <circle cx="11.8" cy="-5.8" r="1.9" fill="#fff" />
        <path d="M-7.6-4.8Q0-7.4 7.2-4.6" fill="none" stroke="#fff" strokeWidth="2.4" />
      </g>
      <path d="M-7-5Q-5-12 3-11.6Q12-14 25-9V-2.6H-7z" fill="#ff8270" />
      <path d="M-7-5.4Q-4-7.4 0-6.4V-2.6H-7z" fill="#ffd9d2" />
      <path d="M6-12.4V-2.8M14-12.4V-2.8M21-10.4V-2.8" stroke="#ffb3a6" strokeWidth="1.6" />
      <path d="M-26-2H26" strokeWidth="2.4" />
    </g>
  )
}
/** Quello che dice, o il suo russare. */
function Bubble({ text }: { text: string }) {
  const wide = text.length * 3 + 6
  return (
    <g transform={`translate(${Math.min(70, 96 - wide / 2)} -29)`}>
      <path d={`M${-wide / 2 + 4} 4l-6 6.4 11-5.4z`} fill="#fff" />
      <rect x={-wide / 2} y="-7" width={wide} height="12" rx="6" fill="#fff" />
      <text y="1.6" fontSize="5.6" fontWeight="800" textAnchor="middle" fill={INK}>
        {text}
      </text>
    </g>
  )
}

const Board = ({ children }: { children: React.ReactNode }) => (
  <>
    <rect x="1" y="-3" width="98" height={CELL * ROWS + 6} rx="7" fill="#e8604c" stroke={INK} strokeWidth="1.4" />
    <rect x="3.4" y="-.6" width="93.2" height={CELL * ROWS + 1.2} rx="5" fill="#432f97" stroke={INK} strokeWidth="1" />
    {children}
  </>
)
const NIGHT = '#1b1450'
const Night = ({ high }: { high: number }) => {
  const top = boardOf(high)
  return (
    <>
      <Fair high={top + 34} tents="#33278a" ground="#251a68" floor={34}>
        <path d={`M84 ${Math.max(22, top - 58)}a9 9 0 1 0 9 11 7.4 7.4 0 0 1-9-11z`} fill="#ffe9a8" />
      </Fair>
      <path d={`M0 ${top + 20}h100V${high}H0z`} fill="#251a68" />
      <g fill="#fff">
        {[
          [9, 44],
          [22, 56],
          [36, 47],
          [66, 58],
          [95, 60],
          [50, 66],
          [6, 70],
        ].map(([x, y], i) => (
          <circle key={i} cx={x} cy={top - y!} r={i % 2 ? 0.5 : 0.8} />
        ))}
      </g>
      {/* I pali che reggono l'insegna. */}
      <path d={`M12 ${top}V${high}M88 ${top}V${high}`} stroke={INK} strokeWidth="6" />
    </>
  )
}

function Play({ data, color, shape, save, finish, error }: QuickPlayProps<BulbsData, BulbsMove>) {
  const [w] = useState(beginBulbs)
  const run = useRef({ last: 0, hands: [] as number[], fingers: new Map<number, number>() })
  const [, redraw] = useState(0)
  const [say, setSay] = useState<string | null>(null)
  const [over, setOver] = useState<string | null>(null)
  const rings = useRef<(SVGCircleElement | null)[]>([])
  const show = () => redraw((n) => n + 1)

  const record = (cell: number, up: boolean) => {
    const r = run.current
    r.hands.push(codeOf(w.tick - r.last, cell, up))
    r.last = w.tick
    save({ hands: [...r.hands] })
  }
  const end = () => {
    const lost = w.tick < BULB_TICKS
    setOver(lost ? 'Tutte accese!' : 'Tempo!')
    play(lost ? 'game.over' : 'game.win', { after: 150 })
    finish({ hands: [...run.current.hands] })
  }
  const down = (event: React.PointerEvent<HTMLElement>) => {
    const [x, y] = spotOf(event)
    const high = (100 * event.currentTarget.clientHeight) / (event.currentTarget.clientWidth || 1)
    const [col, row] = [Math.floor((x - SIDE) / CELL), Math.floor((y - boardOf(high)) / CELL)]
    if (col < 0 || col >= COLS || row < 0 || row >= ROWS || w.over) return
    const cell = row * COLS + col
    const what = pressBulb(w, cell)
    if (!what) return
    record(cell, false)
    if (what === 'tieni') run.current.fingers.set(event.pointerId, cell)
    play(what === 'spenta' ? 'quick.off' : what === 'mezza' ? 'quick.turn' : what === 'tieni' ? 'quick.dim' : 'quick.bad', {
      n: Math.floor(w.off / 12),
    })
    show()
    if (w.over) end()
  }
  const up = (event: React.PointerEvent) => {
    const cell = run.current.fingers.get(event.pointerId)
    if (cell === undefined) return
    run.current.fingers.delete(event.pointerId)
    if (releaseBulb(w, cell)) record(cell, true)
  }
  useTicks(
    () => {
      if (w.over) return false
      const fresh = w.next
      for (const { what } of stepBulbs(data, w)) {
        play(what === 'accesa' ? 'quick.bulb' : 'quick.off', { n: Math.floor(w.off / 12) })
        show()
      }
      if (w.next !== fresh) {
        if (fresh === PINK_FROM) setSay('Rosa: due tocchi!')
        if (fresh === BLUE_FROM) setSay('Azzurra: tienila!')
        if (fresh === PINK_FROM + 5 || fresh === BLUE_FROM + 6) setSay(null)
      }
      if (w.over) end()
      return !w.over
    },
    () =>
      rings.current.forEach((ring, cell) => {
        const { held } = w.cells[cell]!
        ring?.setAttribute('stroke-dasharray', `${held < 0 ? 0 : Math.min(1, (w.tick - held) / HOLD) * 59} 60`)
      }),
  )
  const awake = w.lit >= WORRY
  return (
    <Stage
      sky={NIGHT}
      sign={
        <>
          <Count>{w.off}</Count> {w.off === 1 ? 'spenta' : 'spente'}
          <span className={css.aside} style={{ color: awake ? '#ff8a7a' : undefined }}>
            {w.lit} su {CELLS}
          </span>
        </>
      }
      over={over}
      error={error}
      onPointerDown={down}
      onPointerUp={up}
      onPointerCancel={up}
    >
      <Scene label={`${w.lit} lampadine accese su ${CELLS}`} back={(high) => <Night high={high} />}>
        {(high) => (
          <g transform={`translate(0 ${boardOf(high)})`}>
            <radialGradient id="bagliore">
              <stop offset=".35" stopColor="#ffd97a" />
              <stop offset="1" stopColor="#ffd97a" stopOpacity="0" />
            </radialGradient>
            {/* Più lampadine ci sono, più si illumina la notte. */}
            <ellipse cx="50" cy="40" rx="86" ry="110" fill="url(#bagliore)" opacity={0.055 * w.lit} />
            <g transform="translate(32 -3.6)">
              <Bed color={color} shape={shape} awake={awake} />
            </g>
            <Bubble text={over ? 'E adesso chi dorme?' : (say ?? (awake ? 'Troppa luce!' : w.next ? 'Zzz… zzz…' : 'Spegnile tutte!'))} />
            <Board>
              {w.cells.map((bulb, cell) => (
                <g key={cell} transform={`translate(${centre(cell).join(' ')})`}>
                  <Lamp bulb={bulb} ring={(node) => void (rings.current[cell] = node)} />
                </g>
              ))}
            </Board>
          </g>
        )}
      </Scene>
    </Stage>
  )
}

/** L'insegna com'era alla fine, con chi non è riuscito a dormire. */
function Last({ data, move, color, shape }: QuickLastProps<BulbsData, BulbsMove>) {
  const end = playBulbs(data, move) ?? beginBulbs()
  return (
    <svg viewBox="-12 -30 124 128" style={{ background: NIGHT }}>
      <g transform="translate(50 -3.6)">
        <Bed color={color} shape={shape} awake={end.lit >= WORRY} />
      </g>
      <Board>
        {end.cells.map((bulb, cell) => (
          <g key={cell} transform={`translate(${centre(cell).join(' ')})`}>
            <Lamp bulb={bulb} />
          </g>
        ))}
      </Board>
    </svg>
  )
}

const Tile = ({ kind, left = 1, children }: { kind: Kind; left?: number; children: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#432f97" />
    <g transform="translate(44 40) scale(3)">
      <Lamp bulb={{ on: true, kind, left }} />
      {kind === 2 && <circle r="9.4" fill="none" stroke={INK} strokeWidth="2.6" strokeDasharray="38 60" transform="rotate(-90)" />}
    </g>
    {children}
  </>
)
export const bulbsClient = makeQuick({
  id: 'lampadine',
  rules: bulbsRules,
  Play,
  Last,
  title: 'Le insegne alla fine',
  detail(data, move) {
    const end = playBulbs(data, move)
    return end ? `${Math.round(end.tick / 60)} secondi di resistenza` : ''
  },
  guide: [
    {
      text: 'Gialla: un tocco',
      art: (
        <Tile kind={0}>
          <Finger x={62} y={62} size={0.95} />
        </Tile>
      ),
    },
    {
      text: 'Rosa: due tocchi',
      art: (
        <Tile kind={1} left={2}>
          <Finger x={66} y={64} size={0.95} />
        </Tile>
      ),
    },
    {
      text: 'Azzurra: tieni',
      art: (
        <Tile kind={2}>
          <Finger x={66} y={64} size={0.95} />
        </Tile>
      ),
    },
  ],
  retry: 'Riprova con altre luci',
  tiebreak: 'A parità di lampadine vince chi ha resistito più a lungo.',
})
