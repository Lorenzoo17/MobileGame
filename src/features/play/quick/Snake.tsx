import { useRef, useState } from 'react'
import { seconds } from '../../../../shared/quick/common.ts'
import {
  beginSnake,
  canTurn,
  COLS,
  paceOf,
  playSnake,
  ROWS,
  snakeRules,
  stepSnake,
  xyOf,
  type Snake,
  type SnakeData,
  type SnakeMove,
} from '../../../../shared/quick/snake.ts'
import type { Dir } from '../../../../shared/quick/arrows.ts'
import { play } from '../../../audio/engine.ts'
import {
  Count,
  Finger,
  INK,
  makeQuick,
  Scene,
  setAt,
  Stage,
  useSwipes,
  useTicks,
  type QuickLastProps,
  type QuickPlayProps,
} from './Quick.tsx'
import { Bunting, Bush, Clouds, Fence, Ground, mix, Sun, Tree } from './decor.tsx'
import css from './Quick.module.css'

/** Una casella è larga 10. */
const CELL = 10
const [W, H] = [COLS * CELL, ROWS * CELL]
/** Se nessuno striscia, si parte lo stesso. */
const WAIT_TICKS = seconds(6)
const CANDY = ['#ff5a5f', '#7a2fb5', '#ffa63d', '#1f5fd6']
const END_TEXT = { muro: 'Contro il bordo!', coda: 'Ahi, la coda!', pieno: 'Tutto pieno!', tempo: 'Tempo!' }

const middle = (cell: number): [number, number] => {
  const [x, y] = xyOf(cell)
  return [(x + 0.5) * CELL, (y + 0.5) * CELL]
}
/** Il corpo come linea, dalla testa alla coda; part: quanto si è già dentro la casella nuova. */
function lineOf(body: number[], tail: number | null, part: number) {
  const points = body.map(middle)
  const mix = (a: [number, number], b: [number, number]): [number, number] => [a[0] + (b[0] - a[0]) * part, a[1] + (b[1] - a[1]) * part]
  const head = points[1] ? mix(points[1], points[0]!) : points[0]!
  const end = tail === null ? [] : [mix(middle(tail), points.at(-1)!)]
  return { head, path: `M${[head, ...points.slice(1), ...end].map((p) => `${p[0].toFixed(2)} ${p[1].toFixed(2)}`).join('L')}` }
}

const Lawn = () => (
  <>
    <rect x="-4" y="-1.4" width={W + 8} height={H + 8} rx="6" fill={INK} opacity=".28" />
    <rect x="-4" y="-4" width={W + 8} height={H + 8} rx="5" fill="#a5633a" stroke={INK} strokeWidth="1.6" />
    <rect x="-2.6" y="-2.6" width={W + 5.2} height={H + 5.2} rx="3.8" fill="none" stroke="#c98b52" strokeWidth="1" />
    <path
      d={Array.from({ length: COLS - 1 }, (_, i) => `M${(i + 1) * CELL}-3.4v2.8M${(i + 1) * CELL} ${H + 0.6}v2.8`).join('')}
      stroke="#7d4526"
      strokeWidth=".7"
    />
    <path
      d={Array.from({ length: ROWS - 1 }, (_, i) => `M-3.4 ${(i + 1) * CELL}h2.8M${W + 0.6} ${(i + 1) * CELL}h2.8`).join('')}
      stroke="#7d4526"
      strokeWidth=".7"
    />
    <rect width={W} height={H} rx="2" fill="#8edb7a" />
    <path
      d={Array.from({ length: COLS * ROWS }, (_, i) => xyOf(i))
        .filter(([x, y]) => (x + y) % 2)
        .map(([x, y]) => `M${x * CELL} ${y * CELL}h${CELL}v${CELL}h${-CELL}z`)
        .join('')}
      fill="#7fd06d"
    />
    {/* I ciuffi, del colore del prato: non si confondono con le caramelle. */}
    <path
      d={Array.from({ length: COLS * ROWS }, (_, i) => i)
        .filter((i) => (i * i * 7 + i * 5) % 23 < 4)
        .map((i) => {
          const [x, y] = xyOf(i)
          return `M${x * CELL + 3 + (i % 3)} ${y * CELL + 7}l-.9-2.4m.9 2.4l.3-3.2m-.3 3.2l1.5-2.2`
        })
        .join('')}
      fill="none"
      stroke="#5fb552"
      strokeWidth=".8"
      strokeLinecap="round"
    />
    <path d={`M0 0H${W}V2H0z`} fill={INK} opacity=".12" />
    {[0, 1, 2, 3].map((i) => (
      <g key={i} transform={`translate(${i % 2 ? W + 2 : -2} ${i > 1 ? H + 2 : -2})`} stroke={INK}>
        <circle r="3.4" fill="#ffd43b" strokeWidth="1.2" />
        <path d="M-1.8-1.2q.8-1.2 2-1.2" stroke="#fff" strokeWidth="1" strokeLinecap="round" fill="none" />
      </g>
    ))}
  </>
)
const Sweet = ({ cell, n }: { cell: number; n: number }) => {
  const [x, y] = middle(cell)
  return (
    <g transform={`translate(${x} ${y})`}>
      <ellipse cy="4" rx="5.4" ry="1.3" fill={INK} opacity=".2" />
      <g key={n} className={css.pop} stroke={INK} strokeWidth="1" strokeLinejoin="round">
        <path d="M-2 0L-6.4-3.4V3.4zM2 0L6.4-3.4V3.4z" fill="#fff4e0" />
        <path d="M-5.8 0h2.4M5.8 0H3.4" strokeWidth=".6" />
        <circle r="3.8" fill={CANDY[n % CANDY.length]} />
        <path d="M-1.4 3.2Q1.4.6.6-3.4M1.8 3q1.4-1.4 1.6-3.4" fill="none" stroke="#fff" strokeWidth=".9" opacity=".55" />
        <path d="M-2.4-1.2q.8-1.4 2.2-1.4" fill="none" stroke="#fff" strokeLinecap="round" />
      </g>
    </g>
  )
}
/** La testa guarda verso l'alto, in (0, 0). */
const Head = ({ color, sad }: { color: string; sad?: boolean }) => (
  <>
    {!sad && <path d="M0-6v-3.4m0 0l-1.6-2m1.6 2l1.6-2" stroke="#ff5a5f" strokeWidth="1.1" strokeLinecap="round" fill="none" />}
    <rect x="-5.4" y="-6.2" width="10.8" height="11.8" rx="5" fill={color} stroke={INK} strokeWidth="1.1" />
    <path d="M-1.8 2.6L0 .8l1.8 1.8L0 4.4z" fill={mix(color, INK, 30)} />
    <g fill="#ff5a5f" opacity=".45">
      <circle cx="-3.9" cy="1.3" r="1.1" />
      <circle cx="3.9" cy="1.3" r="1.1" />
    </g>
    {sad ? (
      <path d="M-3.6-3l2.4 2.4m0-2.4L-3.6-.6M3.6-3L1.2-.6m0-2.4l2.4 2.4" stroke={INK} strokeWidth="1" strokeLinecap="round" />
    ) : (
      <>
        <g fill="#fff" stroke={INK} strokeWidth=".6">
          <circle cx="-2.5" cy="-2" r="2" />
          <circle cx="2.5" cy="-2" r="2" />
        </g>
        <circle cx="-2.4" cy="-2.5" r="1.1" fill={INK} />
        <circle cx="2.4" cy="-2.5" r="1.1" fill={INK} />
        <circle cx="-2" cy="-2.9" r=".4" fill="#fff" />
        <circle cx="2.8" cy="-2.9" r=".4" fill="#fff" />
        <path d="M-.9-5v.2M.9-5v.2" stroke={INK} strokeWidth=".7" strokeLinecap="round" />
      </>
    )}
  </>
)
const Body = ({ path, color }: { path: string; color: string }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} stroke={INK} strokeWidth="9" opacity=".22" transform="translate(0 1.8)" />
    <path d={path} stroke={INK} strokeWidth="9.2" />
    <path d={path} stroke={color} strokeWidth="7" />
    <path d={path} stroke={mix(color, INK, 30)} strokeWidth="3.8" strokeDasharray=".1 6" />
    <path d={path} stroke="#fff" strokeWidth="1.2" strokeDasharray="2.4 3.6" opacity=".6" transform="translate(0 -2.2)" />
  </g>
)
/** Il prato più grande che ci sta sotto al cartello, e dove comincia. */
const TOP = 19
const placeIn = (high: number) => {
  const size = Math.min(90 / W, (high - TOP - 8) / H)
  return { size, y: TOP + 1 + Math.max(0, (high - TOP - 8 - H * size) / 2) }
}
/** Il giardino: lo steccato dietro all'aiuola, gli alberi, il sole; davanti i cespugli. */
const Garden = ({ high }: { high: number }) => {
  const { y, size } = placeIn(high)
  const line = y - 1
  return (
    <>
      <Sun x={85} y={34} />
      <Clouds
        at={[
          [17, 30, 0.8],
          [56, 36, 0.6],
        ]}
      />
      <Bunting />
      <path d={`M0 ${line}V${line - 12}Q20 ${line - 20} 44 ${line - 10}T100 ${line - 12}V${line}z`} fill="#8bd3a0" />
      <Tree x={9} base={line} size={1} color="#4fae62" />
      <Tree x={92} base={line} size={1.1} color="#4fae62" />
      <Tree x={70} base={line} size={0.7} color="#63bd72" />
      <Tree x={31} base={line} size={0.75} color="#63bd72" />
      <Fence y={line + 1} />
      <Ground high={high} floor={high - line} color="#5cb865" />
      <Ground high={high} floor={high - y - H * size - 7} color="#52ad5e" />
      <Bush x={7} base={high + 1} size={1.1} color="#3f9d56" berries="#ff5a5f" />
      <Bush x={95} base={high + 1} size={1.3} color="#3f9d56" berries="#ffd43b" />
    </>
  )
}
function Still({ w, color }: { w: Snake; color: string }) {
  const { head, path } = lineOf(w.body, null, 1)
  return (
    <>
      {w.sweet >= 0 && <Sweet cell={w.sweet} n={w.eaten} />}
      <Body path={path} color={color} />
      <g transform={`translate(${head[0]} ${head[1]}) rotate(${w.dir * 90})`}>
        <Head color={color} sad={!!w.over} />
      </g>
    </>
  )
}

function Play({ data, color, save, finish, error }: QuickPlayProps<SnakeData, SnakeMove>) {
  const [w] = useState(() => beginSnake(data))
  const run = useRef({ on: false, idle: 0, tick: 0, tail: null as number | null, waiting: [] as Dir[], turns: [] as number[], last: 0 })
  const [on, setOn] = useState(false)
  const [eaten, setEaten] = useState(0)
  const [over, setOver] = useState<Snake['over']>(null)
  const lines = useRef<SVGGElement>(null)
  const head = useRef<SVGGElement>(null)

  const start = () => {
    run.current.on = true
    setOn(true)
  }
  const swipes = useSwipes((dir) => {
    const r = run.current
    if (!r.on) start()
    // Due curve svelte valgono tutte e due, una per passo.
    const from = r.waiting.at(-1) ?? w.dir
    if (r.waiting.length < 2 && canTurn(from, dir)) r.waiting.push(dir)
  }, true)

  useTicks(
    () => {
      const r = run.current
      if (!r.on && ++r.idle > WAIT_TICKS) start()
      if (!r.on || w.over) return false
      if (++r.tick < paceOf(w.eaten)) return true
      r.tick = 0
      const turn = r.waiting.shift() ?? null
      if (turn !== null) {
        r.turns.push((w.steps - r.last) * 4 + turn)
        r.last = w.steps
        play('quick.turn')
      }
      const before = w.eaten
      const end = w.body.at(-1)!
      stepSnake(data, w, turn)
      r.tail = w.body.at(-1) === end ? null : end
      save({ turns: [...r.turns], steps: w.steps })
      if (w.eaten > before) {
        setEaten(w.eaten)
        play('quick.eat', { n: w.eaten })
      }
      if (w.over) {
        setOver(w.over)
        play(w.over === 'pieno' ? 'game.win' : 'quick.bump')
        if (w.over !== 'pieno') play('game.over', { after: 350 })
        finish({ turns: [...r.turns], steps: w.steps })
      }
      return !w.over
    },
    (part) => {
      const r = run.current
      const done = w.over || !r.on ? 1 : (r.tick + part) / paceOf(w.eaten)
      const line = lineOf(w.body, r.tail, Math.min(1, done))
      for (const path of lines.current?.querySelectorAll('path') ?? []) path.setAttribute('d', line.path)
      setAt(head.current, `translate(${line.head[0]} ${line.head[1]}) rotate(${w.dir * 90})`)
    },
  )
  return (
    <Stage
      sky="#8fdcf5"
      sign={
        <>
          <Count>{eaten}</Count> {eaten === 1 ? 'caramella' : 'caramelle'}
        </>
      }
      hint={on ? null : 'Striscia per girare'}
      over={over && END_TEXT[over]}
      error={error}
      {...swipes}
    >
      <Scene label={`Il serpente ha mangiato ${eaten} caramelle`} back={(high) => <Garden high={high} />}>
        {(high) => {
          const { size, y } = placeIn(high)
          return (
            <>
              <g transform={`translate(${50 - (W * size) / 2} ${y}) scale(${size})`}>
                <Lawn />
                {w.sweet >= 0 && <Sweet cell={w.sweet} n={eaten} />}
                <g ref={lines}>
                  <Body path="M0 0" color={color} />
                </g>
                <g ref={head}>
                  <Head color={color} sad={!!over} />
                </g>
              </g>
            </>
          )
        }}
      </Scene>
    </Stage>
  )
}

function Last({ data, move, color }: QuickLastProps<SnakeData, SnakeMove>) {
  return (
    <svg viewBox={`-6 -6 ${W + 12} ${H + 12}`} style={{ background: '#4aa65a' }}>
      <Lawn />
      <Still w={playSnake(data, move)!} color={color} />
    </svg>
  )
}

const base = beginSnake({ sweets: [0] })
const Shot = ({ snake, children }: { snake: Partial<Snake>; children?: React.ReactNode }) => (
  <>
    <g transform="scale(1.45) translate(-20 -30)">
      <Lawn />
      <Still w={{ ...base, ...snake }} color="#ff8270" />
    </g>
    {children}
  </>
)
const at = (x: number, y: number) => y * COLS + x
export const snakeClient = makeQuick({
  id: 'serpente',
  rules: snakeRules,
  Play,
  Last,
  title: 'Com’è finita',
  detail: (data, move) => `lungo ${playSnake(data, move)!.body.length} caselle`,
  guide: [
    {
      text: 'Striscia: gira',
      art: (
        <Shot snake={{ body: [at(5, 4), at(5, 5), at(5, 6), at(4, 6), at(3, 6)], dir: 0, sweet: at(7, 3) }}>
          <path d="M24 78V44" stroke="#fff" strokeWidth="5" strokeLinecap="round" strokeDasharray="1 9" />
          <Finger x={24} y={38} size={0.75} />
        </Shot>
      ),
    },
    {
      text: 'Mangia e cresci',
      art: (
        <Shot
          snake={{
            body: [at(6, 4), at(5, 4), at(4, 4), at(3, 4), at(3, 5), at(3, 6), at(4, 6), at(5, 6), at(6, 6)],
            dir: 1,
            sweet: at(7, 4),
          }}
        />
      ),
    },
    {
      text: 'Non morderti',
      art: (
        <Shot
          snake={{
            body: [at(5, 5), at(6, 5), at(7, 5), at(7, 4), at(7, 3), at(6, 3), at(5, 3), at(4, 3), at(4, 4), at(4, 5), at(4, 6), at(4, 7)],
            dir: 3,
            sweet: -1,
            over: 'coda',
          }}
        />
      ),
    },
  ],
  retry: 'Riprova con altre caramelle',
  tiebreak: 'A parità di caramelle vince chi ha fatto meno strada.',
})
