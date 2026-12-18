import { ArrowDownLeft, ArrowDownRight, ArrowUpLeft, ArrowUpRight, Pointer } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  allCells,
  cellKey,
  cellsOf,
  firstState,
  generateRollerData,
  repeats,
  replay,
  ROLLER_LIMIT_MS,
  type Board,
  type Dir,
  type RollerData,
  type RollerMove,
  type RollerState,
  type Step,
} from '../../../../shared/roller.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { RoundClock } from '../RoundClock.tsx'
import card from '../rounds/card.module.css'
import {
  EntryList,
  makePractice,
  makeTimed,
  useRivals,
  Who,
  useRoundSender,
  type RoundGame,
  type RoundPlayProps,
  type RoundRevealProps,
} from '../rounds/RoundFlow.tsx'
import { project, type Vec3 } from '../iso/Solid.tsx'
import { blockVerts, boardBox, RollerBoard, rolled, settle, standing } from './RollerBoard.tsx'
import css from './rollerClient.module.css'

/** Un quarto di giro. */
const ROLL_MS = 170
/** La caduta nel vuoto, dopo il giro. */
const FALL_MS = 550
/** Pedana finita: la si guarda tutta colorata prima che arrivi la prossima. */
const CLEAR_MS = 1_000
/** Finite tutte le pedane si resta a guardare l'ultima. */
const END_PAUSE_MS = 1_500

const ease = (t: number) => 1 - (1 - t) ** 2
const boardsText = (n: number) => `${n} ${n === 1 ? 'pedana' : 'pedane'}`
const movesText = (n: number) => `${n} ${n === 1 ? 'mossa' : 'mosse'}`
const allOf = (board: Board) => new Set(allCells(board).map(([x, y]) => cellKey(x, y)))
/** In isometria ogni direzione cade in un quarto dello schermo: est in basso a destra, sud in basso a sinistra. */
const dirOf = (vx: number, vy: number): Dir => (vx >= 0 ? (vy >= 0 ? 'E' : 'N') : vy >= 0 ? 'S' : 'W')

/** Come si mostra una partita a un certo punto: la pedana, le caselle colorate e il blocco fermo. */
function frameOf(data: RollerData, state: RollerState) {
  const done = state.board >= data.boards.length
  const board = data.boards[Math.min(state.board, data.boards.length - 1)]!
  return { board, colored: done ? allOf(board) : state.colored, verts: blockVerts(state.block), done }
}

type Anim = { dir: Dir; from: Vec3[]; start: number; step: Step; next: RollerState }
type Cleared = { board: number; at: number; last: boolean }

/** Si scorre o si tocca un lato del blocco, oppure si usano le frecce; un giro alla volta, con una mossa in coda. */
function Play({ current, pending, error, color, onMove }: RoundPlayProps<RollerData, string>) {
  const data = current.view
  const me = useCurrentUser()
  const [state, setState] = useState(() => firstState(data))
  const [verts, setVerts] = useState(() => standing(...data.boards[0]!.start))
  const [anim, setAnim] = useState<Anim | null>(null)
  const [cleared, setCleared] = useState<Cleared | null>(null)
  const [fresh, setFresh] = useState<Set<string>>()
  const [now, setNow] = useState(() => Date.now())
  const moves = useRef('')
  const queued = useRef<Dir | null>(null)
  const down = useRef<{ x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const sender = useRoundSender<string>(onMove, current.endsAt, error)

  useEffect(() => {
    if (!anim && !cleared) return
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [anim, cleared])

  // Le fasi dell'animazione finiscono qui, guardando l'ora dell'ultimo fotogramma.
  useEffect(() => {
    if (anim) {
      const t = now - anim.start
      if (anim.step === 'fall' ? t < ROLL_MS + FALL_MS : t < ROLL_MS) return
      if (anim.step === 'fall') {
        const board = data.boards[anim.next.board]!
        setVerts(standing(...board.start))
        queued.current = null
      } else {
        const landed = settle(rolled(anim.from, anim.dir, 1))
        setVerts(landed)
        setFresh(new Set(cellsOf(blockAt(landed)).map(([x, y]) => cellKey(x, y))))
        if (anim.step === 'board') {
          const last = anim.next.board >= data.boards.length
          setCleared({ board: state.board, at: now, last })
          queued.current = null
          if (last) sender.sendAfter(moves.current, END_PAUSE_MS)
        }
      }
      setState(anim.next)
      setAnim(null)
    } else if (cleared && !cleared.last && now - cleared.at >= CLEAR_MS) {
      setVerts(standing(...data.boards[state.board]!.start))
      setFresh(undefined)
      setCleared(null)
    }
  }, [now]) // eslint-disable-line react-hooks/exhaustive-deps

  const timeUp = now >= current.endsAt
  const canMove = !pending && !cleared && !sender.sent.current && state.board < data.boards.length

  const start = (dir: Dir) => {
    if (!canMove || Date.now() >= current.endsAt) return
    if (anim) {
      if (anim.step === 'roll') queued.current = dir
      return
    }
    const { state: next, step } = advance(data, state, dir)
    moves.current += dir
    sender.latest.current = moves.current
    setAnim({ dir, from: verts, start: Date.now(), step, next })
    setNow(Date.now())
  }
  const startRef = useRef(start)
  startRef.current = start
  // La mossa in coda parte appena il blocco si ferma, con lo stato già aggiornato.
  useEffect(() => {
    if (anim || !queued.current) return
    const dir = queued.current
    queued.current = null
    startRef.current(dir)
  }, [anim])

  const release = (event: PointerEvent) => {
    const from = down.current
    down.current = null
    if (!from) return
    let vx = event.clientX - from.x
    let vy = event.clientY - from.y
    if (Math.hypot(vx, vy) < 14) {
      // Un tocco: conta da che parte del blocco si è toccato.
      const matrix = svg.current?.getScreenCTM()
      if (!matrix) return
      const middle = verts.reduce<Vec3>((c, v) => [c[0] + v[0] / 8, c[1] + v[1] / 8, c[2] + v[2] / 8], [0, 0, 0])
      const [cx, cy] = project(middle)
      vx = event.clientX - (matrix.a * cx + matrix.c * cy + matrix.e)
      vy = event.clientY - (matrix.b * cx + matrix.d * cy + matrix.f)
    }
    start(dirOf(vx, vy))
  }

  // Cosa si vede adesso.
  const shownBoard = cleared ? cleared.board : Math.min(state.board, data.boards.length - 1)
  const board = data.boards[shownBoard]!
  const colored = cleared ? allOf(board) : state.colored
  const t = anim ? now - anim.start : 0
  const shownVerts = anim ? rolled(anim.from, anim.dir, ease(Math.min(1, t / ROLL_MS))) : verts
  const drop = anim?.step === 'fall' ? Math.max(0, Math.min(1, (t - ROLL_MS) / FALL_MS)) : 0
  const total = allCells(board).length
  const hint = cleared
    ? cleared.last
      ? 'Tutte le pedane colorate!'
      : 'Pedana finita! Arriva la prossima'
    : anim?.step === 'fall' || (state.fell && !anim)
      ? 'Nel vuoto! Si riparte dall’inizio della pedana'
      : timeUp
        ? 'Tempo scaduto'
        : 'Scorri o tocca un lato del blocco'

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} />
      <div className={css.status}>
        <span className={css.boards} aria-label={`Pedana ${shownBoard + 1} di ${data.boards.length}`}>
          {data.boards.map((_, i) => (
            <i
              key={i}
              className={i < state.board ? css.doneBoard : i === shownBoard ? css.nowBoard : undefined}
              style={{ borderColor: color }}
            />
          ))}
        </span>
        <span>
          {cleared ? total : colored.size}/{total} caselle
        </span>
      </div>
      <div
        className={css.stage}
        onPointerDown={(event) => {
          down.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerUp={release}
        onPointerCancel={() => (down.current = null)}
      >
        <div key={shownBoard} className={css.enter}>
          <RollerBoard
            svgRef={svg}
            board={board}
            colored={colored}
            paint={color}
            fresh={fresh}
            block={{ verts: shownVerts, drop, behind: drop > 0 && (anim!.dir === 'N' || anim!.dir === 'W'), color, shape: me.avatar.shape }}
            label={`Pedana ${shownBoard + 1}: ${colored.size} caselle colorate su ${total}`}
          />
        </div>
        {cleared && <p className={css.banner}>{cleared.last ? 'Tutte fatte!' : `Pedana ${cleared.board + 1} finita!`}</p>}
      </div>
      <p className={`${card.hint} ${css.hint}`} aria-live="polite">
        {hint}
      </p>
      <div className={css.pad}>
        {(
          [
            ['W', ArrowUpLeft, 'in alto a sinistra'],
            ['N', ArrowUpRight, 'in alto a destra'],
            ['S', ArrowDownLeft, 'in basso a sinistra'],
            ['E', ArrowDownRight, 'in basso a destra'],
          ] as const
        ).map(([dir, Icon, where]) => (
          <button key={dir} type="button" aria-label={`Rotola ${where}`} onClick={() => start(dir)} disabled={!canMove}>
            <Icon size={30} strokeWidth={2.6} />
          </button>
        ))}
        <span className={css.moves}>{movesText(moves.current.length)}</span>
      </div>
      <FormError message={error} />
    </div>
  )
}

/** Il blocco fermo letto dai suoi spigoli: serve solo per colorare le caselle giuste dopo il giro. */
function blockAt(verts: Vec3[]) {
  const xs = verts.map((v) => v[0])
  const ys = verts.map((v) => v[1])
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  const lie = Math.max(...xs) - x === 2 ? 'x' : Math.max(...ys) - y === 2 ? 'y' : 'up'
  return { x, y, lie } as const
}

/** Com'è andata, a parole: pedane finite, poi caselle e mosse. */
function summary(data: RollerData, moves: string) {
  const state = replay(data, moves)
  const board = data.boards[state.board]
  const cells = board && moves.length > 0 ? `${state.colored.size}/${allCells(board).length}` : null
  return { state, cells }
}

function Reveal({ done, color }: RoundRevealProps<RollerData, string>) {
  const data = done.view
  const moves = done.move ?? ''
  const me = useCurrentUser()
  const { state, cells } = summary(data, moves)
  const frame = frameOf(data, state)
  return (
    <div className={card.result} role="status">
      <div className={css.small}>
        <RollerBoard
          board={frame.board}
          colored={frame.colored}
          paint={color}
          block={frame.done ? undefined : { verts: frame.verts, color, shape: me.avatar.shape }}
          label="Dove sei arrivato"
        />
      </div>
      <p className={card.title}>{state.board === data.boards.length ? 'Tutte le pedane colorate!' : `${boardsText(state.board)} finite`}</p>
      <p>
        <span className={card.big}>{cells ? `${cells} caselle` : movesText(moves.length)}</span>{' '}
        {cells && (
          <span className={card.soft}>
            sulla pedana {state.board + 1}, con {movesText(moves.length)}
          </span>
        )}
      </p>
    </div>
  )
}

const rollerRounds: RoundGame<RollerData, string> = {
  stepLabel: () => 'Pedane',
  stepDetail: ({ view, move }) => `${replay(view, move ?? '').board} finite`,
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(rollerRounds)

const Practice = makePractice<RollerData, RollerData, string>(rollerRounds, {
  generate: () => generateRollerData(),
  view: (data) => data,
  limitsMs: () => [ROLLER_LIMIT_MS],
  // Fuori dalla sala prove bastano le prime due pedane, per capire come rotola.
  firstLevel: (data) => ({ boards: data.boards.slice(0, 2) }),
  outcome: ([done]) => {
    if (!done) return 'Riprova'
    const finished = replay(done.view, done.move ?? '').board
    return finished === done.view.boards.length ? `Tutte e ${finished} le pedane!` : `${boardsText(finished)} su ${done.view.boards.length}`
  },
  retryLabel: 'Riprova con altre pedane',
})

/** Lo schemino: in piedi una casella, disteso due, il vuoto fa ricominciare. */
const GUIDE_SQUARE: Board = { rows: ['###', '###', '###'], start: [0, 0] }
const GUIDE_HOLE: Board = { rows: ['###', '#.#', '###'], start: [0, 0] }
const GUIDE_COLOR = '#ff8270'
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        <li>
          <div className={css.tapping}>
            <RollerBoard
              board={GUIDE_SQUARE}
              colored={new Set(['0,0'])}
              paint={GUIDE_COLOR}
              block={{ verts: standing(0, 0), color: GUIDE_COLOR, shape }}
              label="In piedi colora una casella"
            />
            <Pointer className={css.finger} size={22} strokeWidth={2.4} aria-hidden="true" />
          </div>
          <span>In piedi: 1</span>
        </li>
        <li>
          <RollerBoard
            board={GUIDE_SQUARE}
            colored={new Set(['0,0', '1,0', '2,0'])}
            paint={GUIDE_COLOR}
            block={{ verts: blockVerts({ x: 1, y: 0, lie: 'x' }), color: GUIDE_COLOR, shape }}
            label="Disteso colora due caselle"
          />
          <span>Disteso: 2</span>
        </li>
        <li>
          <RollerBoard
            board={GUIDE_HOLE}
            colored={new Set(['0,0', '1,0', '2,0'])}
            paint={GUIDE_COLOR}
            block={{ verts: standing(1, 1), drop: 0.45, color: GUIDE_COLOR, shape }}
            label="Nel buco si cade e si ricomincia la pedana"
          />
          <span>Evita il vuoto</span>
        </li>
      </ol>
    </figure>
  )
}

type Entry = ChallengeEntryDto<RollerMove>

/** Dove le due strade si dividono la prima volta. */
function firstFork(a: string, b: string) {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return i
  return a === b ? null : Math.min(a.length, b.length)
}

/** Le due partite affiancate, una mossa alla volta: al primo bivio si vede chi ripassa meno. */
function Comparison({ results }: { results: VisibleResults<RollerData, RollerMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const paths = shown.map((entry) => entry.move!.moves)
  const longest = Math.max(0, ...paths.map((p) => p.length))
  const fork = paths.length === 2 ? firstFork(paths[0]!, paths[1]!) : null
  const [step, setStep] = useState(() => fork ?? longest)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => {
      setStep((s) => {
        if (s >= longest) {
          setPlaying(false)
          return s
        }
        return s + 1
      })
    }, 320)
    return () => clearInterval(timer)
  }, [playing, longest])

  return (
    <>
      <section className={card.section} aria-label="Le due strade affiancate">
        <h3>Le strade affiancate</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const moves = entry.move!.moves
            const state = replay(data, moves, step)
            const frame = frameOf(data, state)
            const paint = colorOf(entry)
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <RollerBoard
                    board={frame.board}
                    colored={frame.colored}
                    paint={paint}
                    viewBox={boardBox(frame.board, 4)}
                    block={frame.done ? undefined : { verts: frame.verts, color: paint, shape: entry.player.avatar.shape }}
                    label={`La strada di ${nameOf(entry)} dopo ${movesText(Math.min(step, moves.length))}`}
                  />
                </div>
                <figcaption>
                  <Who color={paint} name={nameOf(entry)} />
                  <span>
                    {frame.done ? 'tutte finite' : `pedana ${state.board + 1}`} · {repeats(data, moves, step)} ripassi
                  </span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <p className={css.step}>
          {step === fork ? <strong>Primo bivio: qui le strade si dividono</strong> : `Mossa ${step} di ${longest}`}
        </p>
        <input
          type="range"
          className={css.range}
          min={0}
          max={longest}
          value={step}
          aria-label="Mossa da guardare"
          onChange={(event) => {
            setPlaying(false)
            setStep(Number(event.target.value))
          }}
        />
        <div className={css.controls}>
          <Button
            variant="secondary"
            onClick={() => {
              if (step >= longest) setStep(0)
              setPlaying(!playing)
            }}
          >
            {playing ? 'Ferma' : 'Una mossa alla volta'}
          </Button>
          {fork !== null && (
            <Button
              variant="secondary"
              onClick={() => {
                setPlaying(false)
                setStep(fork)
              }}
            >
              Al primo bivio
            </Button>
          )}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'pedana' : 'pedane' })}
        detail={(entry: Entry) => {
          const moves = entry.move?.moves ?? ''
          const { cells } = summary(data, moves)
          return cells ? `${cells} caselle · ${movesText(moves.length)}` : movesText(moves.length)
        }}
      />
    </>
  )
}

export const rollerClient: ClientGame<RollerData, RollerMove, RollerData, string> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => `${boardsText(score)} finite`,
  bestNote: (best) => `Le pedane erano ${best}.`,
  moveName: { one: 'mossa', many: 'mosse' },
  tiebreakNote: 'A parità di pedane conta quante caselle hai colorato su quella in corso, poi chi ha fatto meno mosse.',
}
