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
  Fair,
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
    <rect x="-3" y="-3" width={W + 6} height={H + 6} rx="6" fill="#a5633a" stroke={INK} strokeWidth="1.6" />
    <rect width={W} height={H} rx="3" fill="#8edb7a" />
    <path
      d={Array.from({ length: COLS * ROWS }, (_, i) => xyOf(i))
        .filter(([x, y]) => (x + y) % 2)
        .map(([x, y]) => `M${x * CELL} ${y * CELL}h${CELL}v${CELL}h${-CELL}z`)
        .join('')}
      fill="#7fd06d"
    />
  </>
)
const Sweet = ({ cell, n }: { cell: number; n: number }) => {
  const [x, y] = middle(cell)
  return (
    <g transform={`translate(${x} ${y})`}>
      <g key={n} className={css.pop} stroke={INK} strokeWidth="1" strokeLinejoin="round">
        <path d="M-2 0L-6.4-3.4V3.4zM2 0L6.4-3.4V3.4z" fill="#fff4e0" />
        <circle r="3.8" fill={CANDY[n % CANDY.length]} />
        <path d="M-1.6-1.8q1.6-1.2 3 0" fill="none" stroke="#fff" strokeLinecap="round" />
      </g>
    </g>
  )
}
/** La testa guarda verso l'alto, in (0, 0). */
const Head = ({ color, sad }: { color: string; sad?: boolean }) => (
  <>
    {!sad && <path d="M0-6v-3.4m0 0l-1.6-2m1.6 2l1.6-2" stroke="#ff5a5f" strokeWidth="1" strokeLinecap="round" fill="none" />}
    <rect x="-5.2" y="-6" width="10.4" height="11.4" rx="4.8" fill={color} stroke={INK} strokeWidth="1.1" />
    {sad ? (
      <path d="M-3.6-3l2.4 2.4m0-2.4L-3.6-.6M3.6-3L1.2-.6m0-2.4l2.4 2.4" stroke={INK} strokeWidth="1" strokeLinecap="round" />
    ) : (
      <>
        <circle cx="-2.4" cy="-1.8" r="1.8" fill="#fff" />
        <circle cx="2.4" cy="-1.8" r="1.8" fill="#fff" />
        <circle cx="-2.4" cy="-2.3" r="1" fill={INK} />
        <circle cx="2.4" cy="-2.3" r="1" fill={INK} />
      </>
    )}
  </>
)
const Body = ({ path, color }: { path: string; color: string }) => (
  <g fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={path} stroke={INK} strokeWidth="9" />
    <path d={path} stroke={color} strokeWidth="7" />
    <path d={path} stroke="#fff" strokeWidth="1.8" strokeDasharray=".1 5" opacity=".7" />
  </g>
)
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
      sky="#4aa65a"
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
      <Scene
        label={`Il serpente ha mangiato ${eaten} caramelle`}
        back={(high) => <Fair high={high} tents="#5bb56b" ground="#3b8f4c" floor={30} />}
      >
        {(high) => {
          // Il prato più grande che ci sta sotto al cartello.
          const top = 19
          const size = Math.min(95 / W, (high - top - 7) / H)
          return (
            <>
              <g transform={`translate(${50 - (W * size) / 2} ${top + Math.max(0, (high - top - 7 - H * size) / 2)}) scale(${size})`}>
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
