import { Droplets } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  act,
  advance,
  countPipes,
  generatePipesData,
  GUSH,
  movable,
  NEXT_MS,
  opening,
  PIPES_LIMIT_MS,
  ready,
  replay,
  START_MS,
  type Level,
  type PipesData,
  type PipesMove,
  type Play as Machine,
  type Step,
} from '../../../../shared/pipes.ts'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { NightFair } from '../fair/NightFair.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import card from '../rounds/card.module.css'
import {
  EntryList,
  makePractice,
  makeTimed,
  useRivals,
  useRoundSender,
  Who,
  type RoundGame,
  type RoundPlayProps,
  type RoundRevealProps,
} from '../rounds/RoundFlow.tsx'
import { Board, EXTRA } from './Board.tsx'
import css from './pipesClient.module.css'

/** Dopo la perdita si resta un attimo a guardare dov'è uscito. */
const END_PAUSE_MS = 2_400
/** Quanti pixel deve fare il dito perché sia un trascinamento e non un tocco. */
const DRAG_PX = 10
const NO_MOVE: PipesMove = { levels: [] }

const drinksText = (n: number) => `${n} ${n === 1 ? 'granita' : 'granite'}`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: PipesData, move: PipesMove | null) => countPipes(data, move ?? NO_MOVE)?.score ?? 0
const ENDINGS = { pieno: 'Tutte piene!', perdita: 'Che perdita!', peperoncino: 'Che bruciore!' }

function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, ...size }
}

/** Quanto sciroppo c'è nel serbatoio: finché si aspetta si riempie, e quando è pieno parte; poi cala un po' a ogni tubo. */
const tankOf = ({ flow, over }: Machine, part: number) =>
  over?.why === 'pieno' ? 0.1 : flow.length ? Math.max(0.15, 1 - 0.08 * (flow.length - 1 + part)) : over ? 1 : 0.1 + 0.9 * part

type Grip = { cell: number; x: number; y: number; moved: boolean; chosen: boolean }

/** Una macchina dopo l'altra: si scoprono le caselle, si scambiano i tubi, si apre il rubinetto. */
function Play({ current, error, onMove }: RoundPlayProps<PipesData, PipesMove>) {
  const { levels } = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<PipesMove>(onMove, current.endsAt, error)
  const [n, setN] = useState(0)
  const [machine, setMachine] = useState<Machine>(() => opening(levels[0]!))
  const [shut, setShut] = useState(true)
  const [selected, setSelected] = useState<number | null>(null)
  const [drag, setDrag] = useState<{ cell: number; over: number | null } | null>(null)
  const { ref, width, height } = useSize()
  const svg = useRef<SVGSVGElement>(null)
  const ghost = useRef<SVGGElement>(null)
  const grip = useRef<Grip | null>(null)
  const game = useRef({ n: 0, start: openedAt + START_MS, machine, steps: [[]] as Step[][], last: 0, over: false })
  const level = levels[n]!

  const letGo = () => {
    grip.current = null
    setDrag(null)
  }

  /** Fa sentire e vedere quello che è cambiato. */
  const show = (next: Machine) => {
    const g = game.current
    const before = g.machine
    if (next === before) return
    g.machine = next
    setMachine(next)
    if (next.flow.length > before.flow.length) play('pipes.flow', { n: next.flow.length })
    // Lo sciroppo è arrivato nel tubo che si aveva in mano.
    const level = levels[g.n]!
    if (grip.current && !movable(level, next, grip.current.cell)) letGo()
    setSelected((s) => (s !== null && !movable(level, next, s) ? null : s))
    if (!next.over) return
    letGo()
    setSelected(null)
    if (next.over.why === 'pieno') return play('pipes.full', { n: g.n % 8 })
    g.over = true
    play(next.over.why === 'peperoncino' ? 'pipes.hot' : 'pipes.spill')
    play('game.over', { after: 700 })
    sender.sendAfter({ levels: g.steps }, END_PAUSE_MS)
  }

  /** Porta la partita fino ad adesso. */
  const tick = () => {
    const g = game.current
    if (g.over) return
    let t = Math.round(Date.now() - g.start)
    if (g.machine.over) {
      // Il bicchiere è pieno: cala la saracinesca, e dietro si prepara la macchina dopo.
      const since = t - g.machine.over.at
      if (since > 760) setShut(true)
      if (since < NEXT_MS - 330) return
      if (g.n + 1 >= levels.length) {
        g.over = true
        play('game.win')
        return sender.sendAfter({ levels: g.steps }, 600)
      }
      const start = g.start + g.machine.over.at + NEXT_MS
      Object.assign(g, { n: g.n + 1, start, machine: opening(levels[g.n + 1]!), steps: [...g.steps, []], last: 0 })
      sender.latest.current = { levels: g.steps }
      setN(g.n)
      setMachine(g.machine)
      t = Math.round(Date.now() - start)
    }
    setShut(t < -130)
    const now = Math.max(g.last, t)
    if (t >= 0) show(advance(levels[g.n]!, g.machine, now))
    const m = g.machine
    const part = m.over ? 1 : Math.max(0, Math.min(1, (now - m.start) / (m.end - m.start)))
    svg.current?.style.setProperty('--tank', String(tankOf(m, part)))
    svg.current?.style.setProperty('--fill', String(part))
  }
  const tickRef = useRef(tick)
  tickRef.current = tick
  useEffect(() => {
    sender.latest.current ??= { levels: game.current.steps }
    let id = requestAnimationFrame(function loop() {
      tickRef.current()
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [openedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  /** Prova una mossa: la stessa regola del server. */
  const move = (a: number, b: number) => {
    const g = game.current
    const t = Math.max(g.last, Math.round(Date.now() - g.start))
    if (g.over || g.machine.over || t < 0) return false
    const next = act(levels[g.n]!, g.machine, [t, a, b])
    if (!next) return false
    g.last = t
    g.steps = [...g.steps.slice(0, -1), [...g.steps.at(-1)!, [t, a, b]]]
    sender.latest.current = { levels: g.steps }
    show(next)
    return true
  }
  const swap = (a: number, b: number) => {
    play(move(a, b) ? 'pipes.swap' : 'pipes.no')
    setSelected(null)
  }

  const cell = Math.max(0, Math.min((width - 8) / level.cols, height / (level.rows + EXTRA), 88))
  /** Il punto del dito in caselle, e la casella che c'è sotto. */
  const under = (event: PointerEvent) => {
    const box = svg.current!.getBoundingClientRect()
    const x = (event.clientX - box.left) / cell
    const y = (event.clientY - box.top) / cell - 0.95
    const inside = x >= 0 && y >= 0 && x < level.cols && y < level.rows
    return { x, y, cell: inside ? Math.floor(y) * level.cols + Math.floor(x) : null }
  }

  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (grip.current || shut) return
    tick()
    const m = game.current.machine
    const { cell: at } = under(event)
    if (at === null || m.over) return
    if (m.covered[at]) {
      if (move(at, at)) play('pipes.reveal')
      return
    }
    if (!movable(level, m, at)) return play('pipes.no')
    event.currentTarget.setPointerCapture(event.pointerId)
    grip.current = { cell: at, x: event.clientX, y: event.clientY, moved: false, chosen: selected !== null }
    if (selected === null) {
      setSelected(at)
      play('pipes.pick')
    }
  }
  const onDrag = (event: PointerEvent) => {
    const g = grip.current
    if (!g) return
    if (!g.moved && Math.hypot(event.clientX - g.x, event.clientY - g.y) < DRAG_PX) return
    g.moved = true
    const at = under(event)
    const m = game.current.machine
    const over = at.cell !== null && at.cell !== g.cell && movable(level, m, at.cell) ? at.cell : null
    if (selected !== null) setSelected(null)
    setDrag((old) => (old?.cell === g.cell && old.over === over ? old : { cell: g.cell, over }))
    ghost.current?.setAttribute('transform', `translate(${at.x * 100 - 50} ${at.y * 100 - 58})`)
  }
  const onUp = (event: PointerEvent) => {
    const g = grip.current
    if (!g) return
    const at = under(event).cell
    letGo()
    if (g.moved) {
      if (at !== null && at !== g.cell) swap(g.cell, at)
    } else if (g.chosen && selected !== null) {
      if (selected === g.cell) setSelected(null)
      else swap(selected, g.cell)
    }
  }

  const complete = useMemo(() => !machine.over && !machine.gushing && ready(level, machine), [level, machine])
  const was = useRef(false)
  useEffect(() => {
    if (complete && !was.current) play('pipes.ready')
    was.current = complete
  }, [complete])

  const lost = machine.over && machine.over.why !== 'pieno' ? machine.over.why : null
  return (
    <div className={css.play}>
      <NightFair
        fill
        sign={
          <span className={css.order}>
            {lost ? ENDINGS[lost] : machine.over ? 'Granita pronta!' : complete ? 'Apri il rubinetto!' : 'Collega i tubi'}
          </span>
        }
      >
        <div className={css.machine} data-sound="none">
          <div
            className={css.window}
            ref={ref}
            onPointerDown={onDown}
            onPointerMove={onDrag}
            onPointerUp={onUp}
            onPointerCancel={letGo}
            onContextMenu={(e) => e.preventDefault()}
          >
            {cell > 0 && (
              <div className={css.board} style={{ width: level.cols * cell }}>
                <Board
                  key={n}
                  level={level}
                  play={machine}
                  n={n}
                  cell={cell}
                  selected={selected}
                  dragged={drag?.cell ?? null}
                  over={drag?.over ?? null}
                  svg={svg}
                  ghost={ghost}
                  label="La macchina delle granite: i tubi dal serbatoio al bicchiere"
                />
                <p className={css.level} style={{ height: cell * 0.95 }}>
                  <span>
                    Livello <b>{n + 1}</b>
                  </span>
                </p>
                <button
                  type="button"
                  className={complete ? `${css.tap} ${css.lit}` : css.tap}
                  style={{ bottom: Math.min(2, cell * 0.95 - 55) }}
                  disabled={machine.gushing || !!machine.over}
                  onPointerDown={(event) => {
                    event.preventDefault()
                    event.stopPropagation()
                    if (move(GUSH, GUSH)) play('pipes.gush')
                  }}
                  onClick={(event) => event.detail === 0 && move(GUSH, GUSH) && play('pipes.gush')}
                >
                  <Droplets size={22} strokeWidth={2.6} aria-hidden="true" /> Più veloce
                </button>
              </div>
            )}
            <div className={shut ? `${css.shutter} ${css.shut}` : css.shutter} aria-hidden="true" />
          </div>
          {lost && <p className={css.lost}>{ENDINGS[lost]}</p>}
        </div>
        <FormError message={error} />
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: PipesData, move: PipesMove | null) {
  const levels = move?.levels ?? []
  const { passed, used, last } = replay(data, { levels }) ?? { passed: 0, used: 0, last: null }
  const n = last?.n ?? 0
  return {
    passed,
    used,
    swaps: levels.flat().filter(([, a, b]) => a !== b).length,
    n,
    level: data.levels[n]!,
    machine: last?.play ?? opening(data.levels[n]!),
    why: ENDINGS[last?.play.over?.why ?? 'perdita'],
  }
}
type Stats = ReturnType<typeof statsOf>

const Final = ({ stats, size, name }: { stats: Stats; size: number; name: string }) => (
  <div className={css.final}>
    <Board
      level={stats.level}
      play={stats.machine}
      n={stats.n}
      cell={size / stats.level.cols}
      still={{ tank: tankOf(stats.machine, 1), fill: 1 }}
      label={name}
    />
  </div>
)

const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Per granita</dt>
      <dd>{stats.passed ? secondsText(stats.used / stats.passed) : '–'}</dd>
    </div>
    <div>
      <dt>Scambi</dt>
      <dd>{stats.swaps}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<PipesData, PipesMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{drinksText(stats.passed)}</p>
      <div className={css.summary}>
        <Final stats={stats} size={130} name="L’ultima macchina, com’è finita" />
        <div>
          <Numbers stats={stats} />
        </div>
      </div>
    </div>
  )
}

const pipesRounds: RoundGame<PipesData, PipesMove> = {
  bare: true,
  stepLabel: () => 'Macchina',
  stepDetail: ({ view, move }) => drinksText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(pipesRounds)

const Practice = makePractice<PipesData, PipesData, PipesMove>(pipesRounds, {
  generate: () => generatePipesData(),
  view: (data) => data,
  limitsMs: () => [PIPES_LIMIT_MS],
  outcome: ([done]) => drinksText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri tubi',
  firstLevel: ({ levels }) => ({ levels: levels.slice(0, 2) }),
})

// ---------------------------------------------------------------- Lo schemino

const lesson = (tiles: Level['tiles'], covered: number[] = []): Level => ({
  rows: 2,
  cols: 2,
  from: 0,
  to: 1,
  tiles,
  covered,
  leadMs: 1_000,
  tubeMs: 1_000,
})
const [DOWN, BACK] = [{ kind: 'giuSinistra' }, { kind: 'suDestra' }] as const
const mixed = lesson([{ kind: 'dritto' }, BACK, DOWN, { kind: 'peperoncino' }], [0, 2, 3])
const swapping = lesson([BACK, { kind: 'piano' }, { kind: 'dritto' }, { kind: 'dritto' }], [])
const flowing = lesson([BACK, DOWN, { kind: 'peperoncino' }, { kind: 'dritto' }])
const LESSONS: { text: string; level: Level; machine: Machine; selected?: number; over?: number; tank: number }[] = [
  { text: 'Scopri', level: mixed, machine: { ...opening(mixed), covered: [false, false, true, true] }, tank: 0.4 },
  { text: 'Scambia', level: swapping, machine: opening(swapping), selected: 1, over: 2, tank: 0.7 },
  { text: 'Riempi', level: flowing, machine: advance(flowing, opening(flowing), 9_000), tank: 0.1 },
]
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      {LESSONS.map(({ text, level, machine, selected, over, tank }) => (
        <li key={text}>
          <div className={css.guide}>
            <Board level={level} play={machine} n={0} cell={32} selected={selected} over={over} still={{ tank, fill: 1 }} label={text} />
          </div>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<PipesMove>

function Comparison({ results }: { results: VisibleResults<PipesData, PipesMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="L’ultima macchina">
        <h3>L’ultima macchina</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <Final stats={mine} size={118} name={`L’ultima macchina di ${nameOf(entry)}`} />
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>
                    Livello {mine.n + 1}: {mine.why.toLowerCase()}
                  </span>
                </figcaption>
                <Numbers stats={mine} />
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'granita' : 'granite' })}
        detail={(entry: Entry) => `in ${secondsText(stats.get(entry.player.id)?.used ?? 0)}`}
      />
    </>
  )
}

export const pipesClient: ClientGame<PipesData, PipesMove, PipesData, PipesMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: drinksText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di granite vince chi ci ha messo meno.',
}
