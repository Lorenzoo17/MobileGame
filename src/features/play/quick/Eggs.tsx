import { useRef, useState } from 'react'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  basketAt,
  beginEggs,
  DROPS,
  EGG_READ,
  EGG_TICKS,
  eggsRules,
  GOLD,
  GROUND,
  LIVES,
  NEST,
  NESTS,
  playEggs,
  REACH,
  RIM,
  ROTTEN,
  SPRING,
  stepEggs,
  TALL,
  TELL,
  WHITE,
  WORTH,
  type EggKind,
  type EggsData,
  type EggsMove,
} from '../../../../shared/quick/eggs.ts'
import { play } from '../../../audio/engine.ts'
import { Buddy } from '../fair/Buddy.tsx'
import { HenFront } from './hens.tsx'
import {
  Count,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  Stage,
  useDrag,
  useKeys,
  useTicks,
  within,
  YELLOW,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import css from './Quick.module.css'

/** Il campo sta in mezzo: sopra le travi del fienile, sotto la paglia. */
const topOf = (high: number) => Math.max(22, 20 + (high - 18 - TALL) * 0.55)
const SHELL: Record<EggKind, string> = { [WHITE]: '#fffaf0', [GOLD]: '#ffc928', [ROTTEN]: '#9bbf4a', [SPRING]: '#ff9fd0' }

/** Un uovo in piedi, largo 8, con il centro in (0, 0). */
export function EggArt({ kind }: { kind: EggKind }) {
  return (
    <g stroke={INK} strokeWidth=".9" strokeLinejoin="round" strokeLinecap="round">
      {kind === SPRING && <path d="M-2.6 5l5.2 1-5.2 1.3 5.2 1.2" fill="none" strokeWidth="1.1" />}
      <path d="M0-5.6C2.8-5.6 4.3-1.4 4.3 1A4.3 4.3 0 0 1-4.3 1C-4.3-1.4-2.8-5.6 0-5.6z" fill={SHELL[kind]} />
      {kind === GOLD && <path d="M0-2.4l1 2 2.2.3-1.6 1.6.4 2.2L0 2.6l-2 1.1.4-2.2L-3.2-.1l2.2-.3z" fill="#fff6cf" stroke="none" />}
      {kind === SPRING && <path d="M-4 0q2-2 4 0t4 0" fill="none" stroke="#d63f8c" strokeWidth="1.3" />}
      {kind === ROTTEN && (
        <>
          <path d="M-2.4-.9l1.5 1.5m0-1.5L-2.4.6M.9-.9l1.5 1.5m0-1.5L.9.6" strokeWidth=".8" />
          <path d="M-1.6 3q1.6-1.6 3.2 0" fill="none" strokeWidth=".8" />
          <path d="M-6-3q-1.4-1.4 0-2.8t0-2.8M6-3q-1.4-1.4 0-2.8t0-2.8" fill="none" stroke="#6f8f2a" strokeWidth=".8" />
        </>
      )}
      {(kind === WHITE || kind === GOLD) && <path d="M-2.4-1.4q.4-1.5 1.2-2.2" fill="none" stroke="#fff" strokeWidth="1" />}
    </g>
  )
}

/** Dove stanno le uova nel cestino: le ultime sette. */
const HEAP = [
  [-6, 1],
  [6, 1],
  [0, 0.4],
  [-3.4, -2],
  [3.4, -2],
  [-7.4, -2.4],
  [7.4, -2.4],
] as const
/** Chi gioca, con il cestino sulla testa: il bordo sta in (0, 0). */
function Carrier({ color, shape, eggs }: { color: string; shape: AvatarShape; eggs: readonly EggKind[] }) {
  return (
    <g strokeLinejoin="round" strokeLinecap="round">
      <g transform="translate(0 19.5)">
        <Buddy color={color} shape={shape} size={17} />
      </g>
      <path d="M-8.4 16Q-13 12-10.6 5M8.4 16Q13 12 10.6 5" fill="none" stroke={INK} strokeWidth="2.6" />
      {eggs.map((kind, i) => (
        <g key={i} transform={`translate(${HEAP[i]![0]} ${HEAP[i]![1]}) rotate(${(i % 3) * 14 - 14}) scale(.82)`}>
          <EggArt kind={kind} />
        </g>
      ))}
      <path d={`M${-REACH} 0H${REACH}L8.6 12.4H-8.6z`} fill="#e0a154" stroke={INK} strokeWidth="1.2" />
      <path d="M-10.6 4.2h21.2M-9.6 8.3h19.2M-5.6 .6l1 11.6M0 .6v11.6M5.6 .6l-1 11.6" stroke="#a8692c" strokeWidth="1" fill="none" />
      <path d={`M${-REACH - 0.6} 0H${REACH + 0.6}`} stroke={INK} strokeWidth="4" />
      <path d={`M${-REACH - 0.6} 0H${REACH + 0.6}`} stroke="#f3c077" strokeWidth="2.2" />
    </g>
  )
}
const Splat = ({ kind }: { kind: EggKind }) => (
  <g stroke={INK} strokeWidth=".7" strokeLinejoin="round">
    <path d="M-7 0q-1-2 2-2 1-2 4-1.4 3-1.4 4.6.8 4 0 3 2.2-1 1.6-7 1.6T-7 0z" fill={kind === ROTTEN ? '#c9dd86' : '#fffaf0'} />
    <ellipse cy="-1" rx="2.4" ry="1.4" fill={kind === ROTTEN ? '#6f8f2a' : '#ffb81c'} />
  </g>
)
const Hearts = ({ left }: { left: number }) => (
  <svg viewBox="0 0 36 12" className={css.hearts} role="img" aria-label={`${left} ${left === 1 ? 'vita' : 'vite'}`}>
    {Array.from({ length: LIVES }, (_, i) => (
      <path
        key={i}
        d={`M${6 + i * 12} 11C${-2 + i * 12} 5 ${2 + i * 12}-1 ${6 + i * 12} 3 ${10 + i * 12}-1 ${14 + i * 12} 5 ${6 + i * 12} 11z`}
        fill={i < left ? '#ff5a5f' : '#4a3f86'}
      />
    ))}
  </svg>
)

/** Il fienile: le assi, le travi, la finestra con il sole che entra, la paglia. */
function Barn({ high }: { high: number }) {
  const top = topOf(high)
  const floor = top + GROUND
  return (
    <>
      <g fill="#b9683c">
        {Array.from({ length: 9 }, (_, i) => (
          <path key={i} d={`M${i * 12.5 - 0.5} 0h1V${high}h-1z`} />
        ))}
      </g>
      <g stroke={INK} strokeWidth="1.2" strokeLinejoin="round">
        <path d={`M31 ${top + 34}h38v32H31z`} fill="#a9e4f7" />
        <path d={`M31 ${top + 58}q10-7 20-1t18-3v12H31z`} fill="#8bd06b" stroke="none" />
        <circle cx="60" cy={top + 42} r="4" fill={YELLOW} stroke="none" />
        <path d={`M31 ${top + 34}h38v32H31zM50 ${top + 34}v32M31 ${top + 50}h38`} fill="none" stroke={INK} strokeWidth="3.6" />
        <path d={`M31 ${top + 34}h38v32H31zM50 ${top + 34}v32M31 ${top + 50}h38`} fill="none" stroke="#fff4e0" strokeWidth="1.8" />
      </g>
      <path d={`M32 ${top + 67}h36l22 ${GROUND - 66}H10z`} fill="#ffe9a8" opacity=".2" />
      {/* Le travi del tetto e il trespolo. */}
      <g fill="#7d4326" stroke={INK} strokeWidth="1.1" strokeLinejoin="round">
        <path d={`M-2 ${top - 26}L50 ${top - 46} 102 ${top - 26}v7L50 ${top - 39}-2 ${top - 19}z`} />
        <path d={`M20 ${top - 32}h5V${top + 14}h-5zM75 ${top - 32}h5V${top + 14}h-5z`} />
        <path d={`M-2 ${top + 12.6}h104v5H-2z`} fill="#a5683a" />
      </g>
      <path d={`M0 ${floor}q8-3 16 0t17 0 17 0 17 0 17 0 17 0V${high + 2}H0z`} fill="#f0c04f" />
      <path
        d={Array.from({ length: 16 }, (_, i) => `M${3 + i * 6.4} ${floor + 5 + ((i * 5) % 4) * 4}l${i % 2 ? 4 : -4} 2.4`).join('')}
        stroke="#c98f2a"
        strokeWidth="1"
        strokeLinecap="round"
      />
    </>
  )
}
/** Il nido di paglia sul trespolo, davanti alla gallina. */
const Nest = () => (
  <path
    d="M-8.4-2q2-1.6 4 0t4.4 0 4.4 0 4 0q.6 5.4-4 5.6H-4.4Q-9 3.4-8.4-2z"
    fill="#f0c04f"
    stroke={INK}
    strokeWidth=".9"
    strokeLinejoin="round"
  />
)

type Note = { key: number; x: number; y: number; text: string; fill: string }
function Play({ data, color, shape, save, finish, error }: QuickPlayProps<EggsData, EggsMove>) {
  const [w] = useState(beginEggs)
  const run = useRef({ finger: 50, target: 50, was: 50, slide: [] as number[], key: 0, jolt: 0 })
  const [view, setView] = useState({ points: 0, lives: LIVES, falling: [] as { n: number; kind: EggKind }[], held: [] as EggKind[] })
  const [splats, setSplats] = useState<{ key: number; x: number; kind: EggKind }[]>([])
  const [notes, setNotes] = useState<Note[]>([])
  const [moved, setMoved] = useState(false)
  const [over, setOver] = useState<string | null>(null)
  const eggs = useRef(new Map<number, SVGGElement>())
  const hens = useRef<(SVGGElement | null)[]>([])
  const basket = useRef<SVGGElement>(null)

  const slideBy = (by: number) => {
    if (by && !moved) setMoved(true)
    run.current.finger = within(run.current.finger + by, 10, 90)
  }
  const drag = useDrag((dx) => slideBy(dx * 115))
  useKeys({ ArrowLeft: () => slideBy(-19), ArrowRight: () => slideBy(19) })
  const note = (x: number, y: number, text: string, fill: string) =>
    setNotes((all) => [...all.slice(-2), { key: ++run.current.key, x, y, text, fill }])

  useTicks(
    () => {
      const r = run.current
      if (w.over) return false
      if (w.tick % EGG_READ === 0) {
        const next = basketAt(r.finger)
        r.slide.push(next - r.target)
        r.target = next
        save({ slide: [...r.slide] })
      }
      r.was = w.basket
      const before = w.next
      const news = stepEggs(data, w, r.target)
      if (w.next !== before) play('quick.cluck', { n: before })
      let held = view.held
      for (const { what, egg } of news) {
        const worth = WORTH[egg.kind]
        if (what === 'preso') {
          held = [...held, egg.kind].slice(-HEAP.length)
          r.jolt = 1
          play(worth > 1 ? 'quick.star' : 'quick.good', { n: Math.min(9, Math.floor(w.caught / 5)) })
          note(w.basket, RIM - 9, `+${worth}`, worth > 1 ? YELLOW : '#fff')
        } else if (what === 'salto') play('quick.boing')
        else {
          if (what !== 'svanito') play(what === 'marcio' ? 'quick.bad' : 'quick.splat')
          if (what === 'marcio') note(w.basket, RIM - 9, 'Bleah!', '#c9dd86')
          else setSplats((all) => [...all.slice(-3), { key: egg.n, x: egg.x, kind: egg.kind }])
        }
      }
      if (news.some(({ what }) => what !== 'salto') || w.next !== before)
        setView({ points: w.points, lives: w.lives, falling: w.falling.map(({ n, kind }) => ({ n, kind })), held })
      if (w.over) {
        const timed = w.tick >= EGG_TICKS
        setOver(timed ? 'Tempo!' : 'Vite finite!')
        play(timed ? 'game.win' : 'game.over', { after: 200 })
        finish({ slide: [...r.slide] })
      }
      return !w.over
    },
    (part, gap) => {
      const r = run.current
      r.jolt = Math.max(0, r.jolt - gap / 160)
      setAt(basket.current, `translate(${r.was + (w.basket - r.was) * part} ${RIM + r.jolt * 1.6})`)
      for (const egg of w.falling) {
        const lag = w.over ? 0 : 1 - part
        const spin = egg.hops ? egg.vx * 60 : Math.sin(egg.y / 14) * 9
        setAt(eggs.current.get(egg.n) ?? null, `translate(${egg.x - egg.vx * lag} ${egg.y - egg.vy * lag}) rotate(${spin}) scale(1.12)`)
      }
      // La gallina che sta per fare l'uovo si agita.
      const soon = w.over ? undefined : data.eggs[w.next]
      const left = DROPS[w.next]! - w.tick - part
      hens.current.forEach((node, i) => {
        const busy = soon?.nest === i && left < TELL ? 1 - left / TELL : 0
        const squash = Math.sin(busy * Math.PI) * 0.16
        setAt(node, `translate(${NESTS[i]! + Math.sin(left * 1.1) * busy * 0.9} ${NEST - 2.4}) scale(${1.1 + squash} ${1.1 - squash})`)
      })
    },
  )
  return (
    <Stage
      sky="#cf7b48"
      sign={
        <>
          <Count>{view.points}</Count> {view.points === 1 ? 'punto' : 'punti'}
          <span className={css.aside}>
            <Hearts left={view.lives} />
          </span>
        </>
      }
      hint={moved ? null : 'Trascina il cestino'}
      hintTop="56%"
      over={over}
      error={error}
      {...drag}
    >
      <Scene label="Le galline fanno cadere le uova: il cestino le prende" back={(high) => <Barn high={high} />}>
        {(high) => (
          <g transform={`translate(0 ${topOf(high)})`}>
            {NESTS.map((x, i) => (
              <g key={x}>
                <g ref={(node) => void (hens.current[i] = node)} transform={`translate(${x} ${NEST - 2.4}) scale(1.1)`}>
                  <HenFront plume={i} />
                </g>
              </g>
            ))}
            {splats.map(({ key, x, kind }) => (
              <g key={key} transform={`translate(${x} ${GROUND + 2.6})`}>
                <Splat kind={kind} />
              </g>
            ))}
            {view.falling.map(({ n, kind }) => (
              <g key={n} ref={(node) => void (node ? eggs.current.set(n, node) : eggs.current.delete(n))} transform="translate(-50 0)">
                <EggArt kind={kind} />
              </g>
            ))}
            {NESTS.map((x) => (
              <g key={x} transform={`translate(${x} ${NEST - 3})`}>
                <Nest />
              </g>
            ))}
            <g ref={basket} transform={`translate(50 ${RIM})`}>
              <Carrier color={color} shape={shape} eggs={view.held} />
            </g>
            {notes.map(({ key, x, y, text, fill }) => (
              <g key={key} transform={`translate(${within(x, 14, 86)} ${y})`}>
                <text className={css.plus} fontSize="9" fill={fill}>
                  {text}
                </text>
              </g>
            ))}
          </g>
        )}
      </Scene>
    </Stage>
  )
}

/** Quante uova di ogni tipo sono finite nel cestino. */
function haul(data: EggsData, move: EggsMove) {
  const got = [0, 0, 0, 0]
  playEggs(data, move, (news) => {
    for (const { what, egg } of news) if (what === 'preso' || what === 'marcio') got[egg.kind]!++
  })
  return got as [number, number, number, number]
}
function Last({ data, move, color, shape }: QuickLastProps<EggsData, EggsMove>) {
  const got = haul(data, move)
  const kinds = [WHITE, SPRING, GOLD]
  const held = kinds.flatMap((kind) => Array.from({ length: Math.min(3, got[kind]) }, () => kind)).slice(0, HEAP.length)
  return (
    <svg viewBox="0 0 120 84" style={{ background: '#cf7b48' }}>
      <path d="M-30 70q15-4 30 0t30 0 30 0 30 0 30 0 30 0v40H-30z" fill="#f0c04f" />
      <g transform="translate(34 34) scale(1.6)">
        <Carrier color={color} shape={shape} eggs={held} />
      </g>
      {kinds.map((kind, i) => (
        <g key={kind} transform={`translate(80 ${19 + i * 23})`}>
          <g transform="scale(1.6)">
            <EggArt kind={kind} />
          </g>
          <text x="22" y="5" className={css.say} fontSize="14" fill="#fff">
            {got[kind]}
          </text>
        </g>
      ))}
    </svg>
  )
}

const Shed = ({ children }: { children: React.ReactNode }) => (
  <>
    <rect width="100" height="100" fill="#cf7b48" />
    <path d="M0 88q12-4 25 0t25 0 25 0 25 0v14H0z" fill="#f0c04f" />
    {children}
  </>
)
const Tag = ({ x, y, text, fill }: { x: number; y: number; text: string; fill: string }) => (
  <text x={x} y={y} className={css.say} fontSize="16" fill={fill}>
    {text}
  </text>
)
export const eggsClient = makeQuick({
  id: 'uova',
  rules: eggsRules,
  Play,
  Last,
  title: 'I cestini',
  detail(data, move) {
    const [white, gold, rotten, spring] = haul(data, move)
    return `${white + gold + spring} uova prese${gold ? `, ${gold} d’oro` : ''}${rotten ? `, ${rotten} ${rotten === 1 ? 'marcia' : 'marce'}` : ''}`
  },
  guide: [
    {
      text: 'Prendi le uova',
      art: (
        <Shed>
          <g transform="translate(14 22) scale(1.9)">
            <EggArt kind={WHITE} />
          </g>
          <g transform="translate(58 22) scale(1.9)">
            <EggArt kind={GOLD} />
          </g>
          <Tag x={34} y={28} text="+1" fill="#fff" />
          <Tag x={80} y={28} text="+3" fill={YELLOW} />
          <g transform="translate(48 52) scale(1.7)">
            <Carrier color="#4be0b0" shape="tondo" eggs={[WHITE, WHITE, GOLD]} />
          </g>
          <Finger x={76} y={70} size={0.7} />
        </Shed>
      ),
    },
    {
      text: 'Queste rimbalzano',
      art: (
        <Shed>
          <path d="M22 10V80Q48-6 74 72" fill="none" stroke="#fff" strokeWidth="3" strokeDasharray="1 7" strokeLinecap="round" />
          <g transform="translate(48 34) rotate(20) scale(2.6)">
            <EggArt kind={SPRING} />
          </g>
          <Tag x={80} y={28} text="+2" fill={YELLOW} />
        </Shed>
      ),
    },
    {
      text: 'Marce: no!',
      art: (
        <Shed>
          <g transform="translate(50 46) scale(4)">
            <EggArt kind={ROTTEN} />
          </g>
          <path d="M20 16l60 62" stroke="#ff4d5e" strokeWidth="7" strokeLinecap="round" />
        </Shed>
      ),
    },
  ],
  retry: 'Riprova con altre uova',
  tiebreak: 'A parità di punti vince chi ha resistito più a lungo.',
})
