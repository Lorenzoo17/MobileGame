import { ArrowDownLeft, ArrowDownRight, ArrowUpLeft, ArrowUpRight } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  arrived,
  firstState,
  generateTrainData,
  levelsDone,
  LEVEL_POINTS,
  pointsOf,
  replay,
  solve,
  targetOf,
  TRAIN_LIMITS_MS,
  type Dir,
  type TrainData,
  type TrainMap,
  type TrainMove,
  type TrainRun,
  type TrainState,
} from '../../../../shared/train.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { NightFair } from '../fair/NightFair.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { project } from '../iso/Solid.tsx'
import { RoundClock } from '../RoundClock.tsx'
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
import { carsAt, TrainBoard } from './TrainBoard.tsx'
import css from './trainClient.module.css'

/** Una casella. */
const MOVE_MS = 190
/** Alla bandiera, o senza più mosse, si resta un attimo a guardare. */
const END_PAUSE_MS = 1_100
/** Quanto si deve scorrere perché valga una mossa, in pixel. */
const SWIPE = 22
/** Quante mosse possono aspettare che il trenino arrivi: chi tocca in fretta non ne perde. */
const MAX_QUEUE = 4

const pointsText = (n: number) => `${n} ${n === 1 ? 'punto' : 'punti'}`
const movesText = (n: number) => `${n} ${n === 1 ? 'mossa' : 'mosse'}`
const ease = (t: number) => 1 - (1 - t) ** 2
/** In isometria ogni direzione cade in un quarto dello schermo, come nel Rullo. */
const dirOf = (vx: number, vy: number): Dir => (vx >= 0 ? (vy >= 0 ? 'E' : 'N') : vy >= 0 ? 'S' : 'W')

const ARROWS = [
  ['W', ArrowUpLeft, 'in alto a sinistra'],
  ['N', ArrowUpRight, 'in alto a destra'],
  ['S', ArrowDownLeft, 'in basso a sinistra'],
  ['E', ArrowDownRight, 'in basso a destra'],
] as const

type Anim = { start: number; next: TrainState }

/** Si scorre, si tocca una casella vicina o si usano le frecce; una casella alla volta, con le mosse in coda. */
function Play({ current, pending, error, color, onMove }: RoundPlayProps<TrainMap, TrainRun>) {
  const map = current.view
  const me = useCurrentUser()
  const [state, setState] = useState(() => firstState(map))
  const [anim, setAnim] = useState<Anim | null>(null)
  const [bump, setBump] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const path = useRef('')
  const queued = useRef<Dir[]>([])
  const down = useRef<{ x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const sender = useRoundSender<TrainRun>(onMove, current.endsAt, error)

  useEffect(() => {
    if (!anim) return
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [anim])

  const canMove = !pending && !sender.sent.current && state.status === 'run'

  const start = (dir: Dir) => {
    if (!canMove || Date.now() >= current.endsAt) return
    if (anim) {
      if (anim.next.status === 'run' && queued.current.length < MAX_QUEUE) queued.current.push(dir)
      return
    }
    const next = advance(map, state, dir)
    // Di lì non si passa: il trenino dà un colpetto e la mossa non costa niente.
    if (!next) {
      queued.current = []
      setBump((n) => n + 1)
      return
    }
    path.current += dir
    const run = { path: path.current, ms: Math.max(0, Math.round(Date.now() - (current.endsAt - current.limitMs))) }
    sender.latest.current = run
    if (next.status !== 'run') sender.sendAfter(run, MOVE_MS + END_PAUSE_MS)
    setAnim({ start: Date.now(), next })
    setNow(Date.now())
  }
  const startRef = useRef(start)
  startRef.current = start

  useEffect(() => {
    if (!anim || now - anim.start < MOVE_MS) return
    setState(anim.next)
    setAnim(null)
  }, [anim, now])
  // La mossa in coda parte appena il trenino si ferma, con lo stato già aggiornato.
  useEffect(() => {
    const dir = anim ? undefined : queued.current.shift()
    if (dir) startRef.current(dir)
  }, [anim])

  const slide = (event: PointerEvent) => {
    if (!down.current) return
    const [vx, vy] = [event.clientX - down.current.x, event.clientY - down.current.y]
    if (Math.hypot(vx, vy) < SWIPE) return
    // Una mossa per ogni gesto: qui ogni casella costa.
    down.current = null
    start(dirOf(vx, vy))
  }
  const tap = (event: PointerEvent) => {
    if (!down.current) return
    down.current = null
    const matrix = svg.current?.getScreenCTM()
    if (!matrix || anim) return
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse())
    // Vale solo toccando una casella vicina alla locomotiva, così non si sprecano mosse per sbaglio.
    for (const dir of ['N', 'E', 'S', 'W'] as Dir[]) {
      const to = targetOf(map, state, dir)
      if (!to) continue
      const [cx, cy] = project([to[0] + 0.5, to[1] + 0.5, 0])
      if (Math.abs(point.x - cx) / 10 + Math.abs(point.y - cy) / 5 <= 1.1) return start(dir)
    }
  }

  const t = anim ? ease(Math.min(1, (now - anim.start) / MOVE_MS)) : 1
  const moves = anim ? anim.next.moves : state.moves
  const sign =
    state.status === 'arrived'
      ? `Arrivato! +${LEVEL_POINTS + state.moves}`
      : state.status === 'empty'
        ? 'Mosse finite!'
        : state.status === 'stuck'
          ? 'Bloccato!'
          : null

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} />
      <NightFair
        fill
        groundInset={30}
        sign={
          <>
            <span className={css.sign}>
              {sign ?? (
                <>
                  <b key={moves} className={moves <= 2 ? `${css.count} ${css.low}` : css.count}>
                    {moves}
                  </b>{' '}
                  {moves === 1 ? 'mossa' : 'mosse'}
                </>
              )}
            </span>
            <FormError message={error} />
          </>
        }
      >
        <div
          className={css.stage}
          onPointerDown={(event) => {
            down.current = { x: event.clientX, y: event.clientY }
          }}
          onPointerMove={slide}
          onPointerUp={tap}
          onPointerCancel={() => (down.current = null)}
        >
          <div className={css.enter}>
            <TrainBoard
              svgRef={svg}
              map={map}
              state={state}
              cars={anim ? carsAt(state, anim.next, t) : undefined}
              color={color}
              shape={me.avatar.shape}
              bump={bump}
              label={`La mappa: restano ${movesText(moves)}`}
            />
          </div>
        </div>
        <div className={css.pad}>
          {ARROWS.map(([dir, Icon, where]) => (
            <button key={dir} type="button" aria-label={`Vai ${where}`} onClick={() => start(dir)} disabled={!canMove}>
              <Icon size={30} strokeWidth={2.6} />
            </button>
          ))}
        </div>
      </NightFair>
    </div>
  )
}

/** Com'è finito un livello, a parole. */
function endText(map: TrainMap, run: TrainRun | null | undefined) {
  const state = replay(map, run?.path ?? '')
  if (state?.status === 'arrived') return 'Arrivato!'
  if (state?.status === 'empty') return 'Mosse finite'
  if (state?.status === 'stuck') return 'Bloccato'
  return 'Tempo scaduto'
}

function Reveal({ done, color }: RoundRevealProps<TrainMap, TrainRun>) {
  const { view: map, move: run } = done
  const me = useCurrentUser()
  const state = replay(map, run?.path ?? '') ?? firstState(map)
  const points = pointsOf(map, run)
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <TrainBoard map={map} state={state} color={color} shape={me.avatar.shape} label="Dove sei arrivato" />
      </div>
      <p className={card.title}>{endText(map, run)}</p>
      <p>
        <span className={card.big}>{pointsText(points)}</span>{' '}
        {points > 0 && (
          <span className={card.soft}>
            {LEVEL_POINTS} + {state.moves === 1 ? '1 mossa avanzata' : `${state.moves} mosse avanzate`}
          </span>
        )}
      </p>
    </div>
  )
}

const trainRounds: RoundGame<TrainMap, TrainRun> = {
  stepLabel: (i) => `Livello ${i + 1}`,
  stepDetail: ({ view, move }) => pointsText(pointsOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Prossimo livello',
  over: ({ view, move }) => !arrived(view, move),
  sofar: (done) => pointsText(done.reduce((sum, d) => sum + pointsOf(d.view, d.move), 0)),
}

const Timed = makeTimed(trainRounds)

const Practice = makePractice<TrainData, TrainMap, TrainRun>(trainRounds, {
  generate: () => generateTrainData(),
  view: (data, round) => data.maps[round]!,
  limitsMs: () => TRAIN_LIMITS_MS,
  outcome: (done) => `Livello ${done.length}: ${pointsText(done.reduce((sum, d) => sum + pointsOf(d.view, d.move), 0))}`,
  retryLabel: 'Riprova con altre mappe',
})

/** Lo schemino: ogni casella una mossa, il gettone con il suo vagone, la bandiera. */
const GUIDE_MAP: TrainMap = {
  rows: ['##f', '#o#', '###'],
  train: [
    [1, 2],
    [0, 2],
  ],
  moves: 3,
}
const GUIDE_STEPS = [
  { path: '', text: 'Ogni casella, una mossa' },
  { path: 'N', text: '+3 mosse, ma un vagone in più' },
  { path: 'NNE', text: 'Arriva alla bandiera' },
]
const GUIDE_COLOR = '#ff8270'
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE_STEPS.map(({ path, text }) => (
          <li key={text}>
            <div className={css.guide}>
              <TrainBoard map={GUIDE_MAP} state={replay(GUIDE_MAP, path)!} color={GUIDE_COLOR} shape={shape} least={0} label={text} />
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

type Entry = ChallengeEntryDto<TrainMove>

/** Fino a quale livello è arrivato un giocatore: quello dove si è fermato (o l'ultimo, se li ha fatti tutti). */
const reached = (data: TrainData, move: TrainMove) => Math.min(data.maps.length, levelsDone(data, move) + 1)

/** Un livello alla volta: le strade affiancate, una mossa alla volta, e la migliore se la si vuole vedere. */
function Comparison({ results }: { results: VisibleResults<TrainData, TrainMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const levels = Math.max(1, ...shown.map((e) => reached(data, e.move!)))
  // Si apre sull’ultimo livello giocato da tutti e due: lì c’è qualcosa da confrontare.
  const [chosen, setChosen] = useState(() => Math.min(levels, ...shown.map((e) => reached(data, e.move!))) - 1)
  const level = Math.min(chosen, levels - 1)
  const [withBest, setWithBest] = useState(false)
  const map = data.maps[level]!
  const best = useMemo(() => (withBest ? solve(map) : null), [withBest, map])
  const paths = [
    ...shown
      .filter((entry) => reached(data, entry.move!) > level)
      .map((entry) => ({
        id: entry.player.id,
        name: nameOf(entry),
        color: colorOf(entry),
        shape: entry.player.avatar.shape,
        path: entry.move!.runs[level]?.path ?? '',
      })),
    ...(best ? [{ id: 'best', name: 'La migliore', color: '#b9a5ff', shape: undefined, path: best.path }] : []),
  ]
  const longest = Math.max(0, ...paths.map((p) => p.path.length))
  // null: si guarda la fine, anche quando si cambia livello.
  const [chosenStep, setStep] = useState<number | null>(null)
  const step = Math.min(longest, chosenStep ?? longest)
  const [playing, setPlaying] = useState(false)

  useEffect(() => {
    if (!playing) return
    const timer = setInterval(() => setStep((s) => (s ?? 0) + 1), 320)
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
            const state = replay(map, path, step)!
            return (
              <figure key={id}>
                <div className={css.small}>
                  <TrainBoard
                    map={map}
                    state={state}
                    color={color}
                    shape={shape}
                    label={`La strada di ${name} dopo ${movesText(state.steps)}`}
                  />
                </div>
                <figcaption>
                  <Who color={color} name={name} />
                  <span>{step >= path.length ? endText(map, { path, ms: 0 }) : `restano ${movesText(state.moves)}`}</span>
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
            {withBest ? 'Nascondi la migliore' : 'La strada migliore'}
          </Button>
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => `fino al livello ${reached(data, entry.move!)}`}
      />
    </>
  )
}

export const trainClient: ClientGame<TrainData, TrainMove, TrainMap, TrainRun> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: pointsText,
  moveName: { one: 'livello', many: 'livelli' },
  tiebreakNote: 'A parità di punti vince chi ha finito i livelli in meno tempo.',
}
