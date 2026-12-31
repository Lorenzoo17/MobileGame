import { Pointer } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  allCells,
  boardsDone,
  cellKey,
  cellsOf,
  cleared,
  firstState,
  generateRollerData,
  repeats,
  replay,
  runsOf,
  solveBoard,
  type Board,
  type Dir,
  type RollerData,
  type RollerMove,
  type RollerState,
} from '../../../../shared/roller.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { GAME_WORDS } from '../games/words.ts'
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
import type { Vec3 } from '../iso/Solid.tsx'
import { Arrows, SteerHint, useSteer } from '../iso/steer.tsx'
import { blockVerts, boardBox, RollerBoard, rolled, settle, standing } from './RollerBoard.tsx'
import { Clouds } from '../quick/decor.tsx'
import { Scene } from '../quick/Quick.tsx'
import css from './rollerClient.module.css'

/** Un quarto di giro. */
const ROLL_MS = 170
/** La caduta nel vuoto, dopo il giro. */
const FALL_MS = 550
/** Pedana finita: la si guarda tutta colorata un attimo. */
const CLEAR_MS = 1_000

const ease = (t: number) => 1 - (1 - t) ** 2
const boardsText = GAME_WORDS.rullo.score
const movesText = (n: number) => `${n} ${n === 1 ? 'mossa' : 'mosse'}`
const againText = (n: number) => `${n} ${n === 1 ? 'ripasso' : 'ripassi'}`
const cellsText = (board: Board, state: RollerState) => `${state.colored.size}/${allCells(board).length} caselle`
const DIRS: Dir[] = ['N', 'E', 'S', 'W']
/** Le frecce accanto al blocco, solo dalla parte dove non cade nel vuoto. */
function waysFrom(board: Board, state: RollerState) {
  const cells = cellsOf(state.block)
  const [xs, ys] = [cells.map(([x]) => x), cells.map(([, y]) => y)]
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs) + 1, Math.min(...ys), Math.max(...ys) + 1]
  const [mx, my] = [(x0 + x1) / 2, (y0 + y1) / 2]
  const spots = { N: [mx, y0 - 0.5], E: [x1 + 0.5, my], S: [mx, y1 + 0.5], W: [x0 - 0.5, my] } as const
  return DIRS.filter((dir) => !advance(board, state, dir).fell).map((dir) => ({ dir, x: spots[dir][0], y: spots[dir][1] }))
}

type Anim = { dir: Dir; from: Vec3[]; start: number; next: RollerState }

/** Si trascina o si tocca da che parte rotolare; un giro alla volta, con una mossa in coda. */
function Play({ current, round, pending, error, color, onMove }: RoundPlayProps<Board, string>) {
  const board = current.view
  const me = useCurrentUser()
  const [state, setState] = useState(() => firstState(board))
  const [verts, setVerts] = useState(() => standing(...board.start))
  const [anim, setAnim] = useState<Anim | null>(null)
  const [fresh, setFresh] = useState<Set<string>>()
  const [now, setNow] = useState(() => Date.now())
  const moves = useRef('')
  const queued = useRef<Dir | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const sender = useRoundSender<string>(onMove, current.endsAt, error)

  useEffect(() => {
    if (!anim) return
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [anim])

  // Il giro finisce qui, guardando l'ora dell'ultimo fotogramma.
  useEffect(() => {
    if (!anim || now - anim.start < ROLL_MS + (anim.next.fell ? FALL_MS : 0)) return
    if (anim.next.fell) {
      setVerts(standing(...board.start))
      queued.current = null
    } else {
      const landed = settle(rolled(anim.from, anim.dir, 1))
      setVerts(landed)
      setFresh(new Set(cellsOf(blockAt(landed)).map(([x, y]) => cellKey(x, y))))
    }
    setState(anim.next)
    setAnim(null)
  }, [anim, now, board])

  const canMove = !pending && !sender.sent.current && !state.done

  const start = (dir: Dir) => {
    if (!canMove || Date.now() >= current.endsAt) return
    if (anim) {
      if (!anim.next.fell && !anim.next.done) queued.current = dir
      return
    }
    const next = advance(board, state, dir)
    moves.current += dir
    sender.latest.current = moves.current
    if (next.fell) play('roller.fall', { after: ROLL_MS * 0.6 })
    else if (next.colored.size > state.colored.size) {
      play('roller.paint', { n: (next.colored.size / allCells(board).length) * 12, after: ROLL_MS * 0.6 })
    } else play('roller.roll', { after: ROLL_MS * 0.6 })
    if (next.done) {
      play('game.win', { after: ROLL_MS + 120 })
      sender.sendAfter(moves.current, ROLL_MS + CLEAR_MS)
    }
    setAnim({ dir, from: verts, start: Date.now(), next })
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

  const steer = useSteer({
    svg,
    // Il centro del blocco.
    from: () => verts.reduce<Vec3>((c, v) => [c[0] + v[0] / 8, c[1] + v[1] / 8, c[2] + v[2] / 8], [0, 0, 0]),
    go: (dirs) => {
      const at = anim ? anim.next : state
      start(dirs.find((dir) => !advance(board, at, dir).fell) ?? dirs[0]!)
    },
  })

  // Cosa si vede adesso.
  const t = anim ? now - anim.start : 0
  const falling = !!anim?.next.fell
  const shownVerts = anim ? rolled(anim.from, anim.dir, ease(Math.min(1, t / ROLL_MS))) : verts
  const drop = falling ? Math.max(0, Math.min(1, (t - ROLL_MS) / FALL_MS)) : 0
  const first = round === 0 && moves.current === ''

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} over={state.done} />
      <div className={css.status}>
        <span>{cellsText(board, state)}</span>
        <span>{movesText(moves.current.length)}</span>
      </div>
      <div className={css.stage} {...steer}>
        <div className={css.scenery} aria-hidden="true">
          <Scene label="" back={Sky} />
        </div>
        <div className={css.enter}>
          <RollerBoard
            svgRef={svg}
            board={board}
            colored={state.colored}
            paint={color}
            fresh={fresh}
            block={{ verts: shownVerts, drop, behind: drop > 0 && (anim!.dir === 'N' || anim!.dir === 'W'), color, shape: me.avatar.shape }}
            label={`La pedana: ${cellsText(board, state)} colorate`}
          >
            {canMove && !anim && <Arrows key={`mossa${moves.current.length}`} at={waysFrom(board, state)} late={!first} />}
          </RollerBoard>
        </div>
        {state.done && <p className={css.banner}>Pedana finita!</p>}
      </div>
      <p className={`${card.hint} ${css.hint}`} aria-live="polite">
        {falling || (state.fell && !anim) ? 'Nel vuoto! Si ricomincia' : first ? <SteerHint /> : null}
      </p>
      <FormError message={error} />
    </div>
  )
}

/** Il cielo dietro alla pedana: solo due nuvole chiare e una collina, per non distrarre dalle caselle. */
const Sky = (high: number) => (
  <>
    <Clouds
      color="#dff2ff"
      at={[
        [16, high * 0.12, 0.9],
        [85, high * 0.2, 0.7],
      ]}
    />
    <path d={`M0 ${high * 0.84}Q34 ${high * 0.76} 62 ${high * 0.83}T100 ${high * 0.81}V${high + 2}H0z`} fill="#b5e3c6" />
  </>
)

/** Il blocco fermo letto dai suoi spigoli: serve solo per colorare le caselle giuste dopo il giro. */
function blockAt(verts: Vec3[]) {
  const xs = verts.map((v) => v[0])
  const ys = verts.map((v) => v[1])
  const [x, y] = [Math.min(...xs), Math.min(...ys)]
  const lie = Math.max(...xs) - x === 2 ? 'x' : Math.max(...ys) - y === 2 ? 'y' : 'up'
  return { x, y, lie } as const
}

function Reveal({ done, color }: RoundRevealProps<Board, string>) {
  const { view: board } = done
  const me = useCurrentUser()
  const state = replay(board, done.move ?? '')
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <RollerBoard
          board={board}
          colored={state.colored}
          paint={color}
          block={{ verts: blockVerts(state.block), color, shape: me.avatar.shape }}
          label="Dove sei arrivato"
        />
      </div>
      <p className={card.title}>{state.done ? 'Pedana finita!' : 'Tempo scaduto'}</p>
      <p>
        <span className={card.big}>{cellsText(board, state)}</span> <span className={card.soft}>con {movesText(state.moves)}</span>
      </p>
    </div>
  )
}

const rollerRounds: RoundGame<Board, string> = {
  stepLabel: (i) => `Livello ${i + 1}`,
  stepDetail: ({ view, move }) => cellsText(view, replay(view, move ?? '')),
  Play,
  Reveal,
  nextLabel: 'Prossima pedana',
  over: ({ view, move }) => !cleared(view, move),
}

const Timed = makeTimed(rollerRounds)

const Practice = makePractice<RollerData, Board, string>(rollerRounds, {
  generate: () => generateRollerData(),
  view: (data, round) => data.boards[round]!,
  limitsMs: (data) => data.limits,
  outcome: (done) => {
    const finished = done.filter((d) => cleared(d.view, d.move)).length
    return `${boardsText(finished)} ${finished === 1 ? 'finita' : 'finite'}`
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
              label="Trascina o tocca una freccia per farlo rotolare"
            >
              <Arrows at={waysFrom(GUIDE_SQUARE, firstState(GUIDE_SQUARE))} />
            </RollerBoard>
            <Pointer className={css.finger} size={22} strokeWidth={2.4} aria-hidden="true" />
          </div>
          <span>Trascina o tocca</span>
        </li>
        <li>
          <RollerBoard
            board={GUIDE_SQUARE}
            colored={new Set(['0,0', '1,0', '2,0'])}
            paint={GUIDE_COLOR}
            block={{ verts: blockVerts({ x: 1, y: 0, lie: 'x' }), color: GUIDE_COLOR, shape }}
            label="Disteso colora due caselle"
          />
          <span>Colora tutto</span>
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

/** Anche le sfide di quando le pedane erano sei, con le mosse tutte di fila. */
type SavedMove = RollerMove | { moves: string }
type Entry = ChallengeEntryDto<SavedMove>

/** Un livello alla volta: le strade affiancate, una mossa alla volta, e una buona strada se la si vuole vedere. */
function Comparison({ results }: { results: VisibleResults<RollerData, SavedMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const runs = (entry: Entry) => runsOf(data, entry.move!)
  /** Fino a quale livello è arrivato un giocatore: quello dove si è fermato (o l'ultimo, se li ha fatti tutti). */
  const reached = (entry: Entry) => Math.min(data.boards.length, boardsDone(data, runs(entry)) + 1)
  const levels = Math.max(1, ...shown.map(reached))
  // Si apre sull’ultimo livello giocato da tutti e due: lì c’è qualcosa da confrontare.
  const [chosen, setChosen] = useState(() => Math.min(levels, ...shown.map(reached)) - 1)
  const level = Math.min(chosen, levels - 1)
  const [withBest, setWithBest] = useState(false)
  const board = data.boards[level]!
  const best = useMemo(() => (withBest ? solveBoard(board) : null), [withBest, board])
  const paths = [
    ...shown
      .filter((entry) => reached(entry) > level)
      .map((entry) => ({
        id: entry.player.id,
        name: nameOf(entry),
        color: colorOf(entry),
        shape: entry.player.avatar.shape,
        path: runs(entry).runs[level] ?? '',
      })),
    ...(best === null ? [] : [{ id: 'best', name: 'Una buona strada', color: '#b9a5ff', shape: undefined, path: best }]),
  ]
  const longest = Math.max(0, ...paths.map((p) => p.path.length))
  // null: si guarda la fine, anche quando si cambia livello.
  const [chosenStep, setStep] = useState<number | null>(null)
  const step = Math.min(longest, chosenStep ?? longest)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setStep((n) => (n ?? 0) + 1), 320)
    return () => clearInterval(timer)
  }, [playing])
  useEffect(() => {
    if (playing && step >= longest) setPlaying(false)
  }, [playing, step, longest])

  return (
    <>
      <section className={card.section} aria-label="Le strade affiancate">
        <h3>Le strade, livello per livello</h3>
        <div className={css.levels}>
          {Array.from({ length: levels }, (_, i) => (
            <button
              key={i}
              type="button"
              aria-label={`Livello ${i + 1}`}
              aria-pressed={i === level}
              onClick={() => {
                setChosen(i)
                setStep(null)
                setPlaying(false)
              }}
            >
              {i + 1}
            </button>
          ))}
        </div>
        <div className={css.side}>
          {paths.map(({ id, name, color, shape, path }) => {
            const state = replay(board, path, step)
            return (
              <figure key={id}>
                <div className={css.small}>
                  <RollerBoard
                    board={board}
                    colored={state.colored}
                    paint={color}
                    viewBox={boardBox(board, 4)}
                    block={{ verts: blockVerts(state.block), color, shape }}
                    label={`La strada di ${name} dopo ${movesText(state.moves)}`}
                  />
                </div>
                <figcaption>
                  <Who color={color} name={name} />
                  <span>
                    {state.done ? `finita in ${movesText(state.moves)}` : cellsText(board, state)} · {againText(repeats(board, path, step))}
                  </span>
                </figcaption>
              </figure>
            )
          })}
        </div>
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
          <Button variant="secondary" onClick={() => setWithBest(!withBest)}>
            {withBest ? 'Nascondi la strada' : 'Una buona strada'}
          </Button>
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'pedana' : 'pedane' })}
        detail={(entry: Entry) => `fino al livello ${reached(entry)}`}
      />
    </>
  )
}

export const rollerClient: ClientGame<RollerData, SavedMove, Board, string> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di pedane conta quante caselle hai colorato sull’ultima, poi chi ha fatto meno mosse.',
}
