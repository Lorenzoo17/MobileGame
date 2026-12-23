import { Hand } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  carAt,
  countTraffic,
  generateTrafficData,
  JAM,
  KINDS,
  meanWaitMs,
  opening,
  replay,
  step,
  tap,
  TICK_MS,
  TRAFFIC_LIMIT_MS,
  type End,
  type Kind,
  type Tap,
  type TrafficData,
  type TrafficMove,
  type World,
} from '../../../../shared/traffic.ts'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
import { useGuests } from '../fair/guests.ts'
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
import type { Aim, Film } from './CrossingScene.tsx'
import { KIND_NAMES, LAWN } from './look.ts'
import { Plan, VehicleIcon } from './Plan.tsx'
import css from './trafficClient.module.css'

const loadScene = () => import('./CrossingScene.tsx')
const CrossingScene = lazy(loadScene)

/** Dopo lo scontro si resta un attimo a guardare. */
const END_PAUSE_MS = 2_000
const NO_MOVE: TrafficMove = { taps: [] }

const passedText = (n: number) => `${n} ${n === 1 ? 'veicolo' : 'veicoli'}`
const scoreOf = (data: TrafficData, move: TrafficMove | null) => countTraffic(data, move ?? NO_MOVE)?.score ?? 0
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`

const LANE_NAMES = ['in cima al viale', 'in fondo al viale', 'a sinistra', 'a destra', 'sul binario']
function endText(data: TrafficData, over: End | null) {
  if (!over) return 'Traffico finito'
  if (over.why === 'coda') return `Troppa coda ${LANE_NAMES[over.lane] ?? ''}`.trim()
  const [a, b] = [data.traffic[over.a]!.kind, data.traffic[over.b]!.kind]
  return a === b ? `Scontro fra due ${KIND_NAMES[a].many}` : `Scontro fra ${KIND_NAMES[a].un} e ${KIND_NAMES[b].un}`
}

/** Cambia qualcosa che si vede fuori dal movimento: chi c'è, chi è fermo, chi aspetta fuori. */
const signOf = (world: World) =>
  `${world.cars.map((c) => `${c.n}${c.held ? 'x' : ''}`).join()}|${world.outside.map((q) => q.length).join()}|${world.over?.why ?? ''}`

const waitingOutside = (world: World) => world.outside.slice(0, 5).reduce((sum, q) => Math.max(sum, q.length), 0)

/** Si tocca un veicolo per volta; il traffico va avanti da solo. */
function Play({ current, error, onMove }: RoundPlayProps<TrafficData, TrafficMove>) {
  const data = current.view
  const startedAt = current.endsAt - current.limitMs
  const guestOf = useGuests()
  const sender = useRoundSender<TrafficMove>(onMove, current.endsAt, error)
  const [world, setWorld] = useState(() => opening(data))
  const [touched, setTouched] = useState(false)
  const film = useRef<Film>({ before: world, after: world, part: 1, crashed: null })
  const aim = useRef<Aim | null>(null)
  const taps = useRef<Tap[]>([])
  /** Lo scatto dell'ultimo tocco. */
  const mark = useRef(0)
  const crashedAt = useRef(0)

  const show = (next: World) => setWorld((old) => (signOf(old) === signOf(next) ? old : next))

  /** Porta il traffico fino ad adesso. */
  const advance = () => {
    const now = Date.now()
    const due = (now - startedAt) / TICK_MS
    const f = film.current
    while (!f.after.over && f.after.tick + 1 <= due) {
      const old = f.after
      const next = step(data, old)
      if (next.gone.length > old.gone.length) {
        play('traffic.pass', { n: next.gone.length % 5 })
        if (Math.floor(next.gone.length / 10) > Math.floor(old.gone.length / 10)) play('game.mark', { n: next.gone.length / 10 - 1 })
      }
      const fresh = next.cars.at(-1)
      if (fresh && fresh.n !== old.cars.at(-1)?.n && fresh.kind === 'trenino' && fresh.pos === 0) play('traffic.train')
      if (waitingOutside(next) > Math.max(JAM - 2, waitingOutside(old))) play('traffic.horn')
      f.before = old
      f.after = next
      if (next.over) {
        crashedAt.current = now
        play(next.over.why === 'scontro' ? 'traffic.crash' : 'traffic.horn')
        play('game.over', { after: 600 })
        sender.sendAfter({ taps: taps.current }, END_PAUSE_MS)
      }
    }
    f.part = f.after.over ? 1 : Math.max(0, Math.min(1, due - f.after.tick))
    f.crashed = f.after.over ? now - crashedAt.current : null
    show(f.after)
  }
  const advanceRef = useRef(advance)
  advanceRef.current = advance

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let id = requestAnimationFrame(function loop() {
      advanceRef.current()
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const touch = (event: PointerEvent) => {
    const at = aim.current?.(event.clientX, event.clientY)
    advance()
    const f = film.current
    const car = at && carAt(f.after, ...at)
    const next = car && tap(f.after, car.n)
    if (!next) return
    taps.current = [...taps.current, [f.after.tick - mark.current, car.n]]
    mark.current = f.after.tick
    sender.latest.current = { taps: taps.current }
    play(car.held ? 'traffic.go' : 'traffic.stop', { pan: at[0] / 9_000 })
    f.after = next
    setTouched(true)
    show(next)
  }

  const riderOf = useCallback(
    (n: number) => {
      const { avatar } = guestOf(n)
      return { color: AVATAR_FILL[avatar.color], shape: avatar.shape }
    },
    [guestOf],
  )
  const passed = world.gone.length
  const full = waitingOutside(world) >= JAM - 1
  return (
    <div className={css.play} style={{ background: LAWN }} onPointerDown={touch} onContextMenu={(e) => e.preventDefault()}>
      <Suspense fallback={null}>
        <CrossingScene world={world} film={film} aim={aim} riderOf={riderOf} />
      </Suspense>
      <div className={css.top}>
        <p className={full && !world.over ? `${css.sign} ${css.full}` : css.sign}>
          <b className={css.count}>{passed}</b>{' '}
          {full && !world.over ? '· Coda quasi piena!' : passed === 1 ? 'veicolo passato' : 'veicoli passati'}
        </p>
        <FormError message={error} />
      </div>
      {world.over ? (
        <p className={css.crash}>{world.over.why === 'scontro' ? 'Sbam!' : 'Ingorgo!'}</p>
      ) : (
        <p className={touched ? `${css.hint} ${css.gone}` : css.hint} aria-hidden="true">
          <Hand size={24} strokeWidth={2.4} /> Tocca un veicolo
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: TrafficData, move: TrafficMove | null) {
  const end = replay(data, move ?? NO_MOVE) ?? opening(data)
  const counts = new Map<Kind, number>()
  for (const n of end.gone) counts.set(data.traffic[n]!.kind, (counts.get(data.traffic[n]!.kind) ?? 0) + 1)
  return { end, counts, wait: meanWaitMs(end), time: end.tick * TICK_MS }
}
type Stats = ReturnType<typeof statsOf>

const VEHICLES = KINDS.filter((kind) => kind !== 'persona')

const Final = ({ stats, name }: { stats: Stats; name: string }) => (
  <Plan cars={stats.end.cars} outside={stats.end.outside.slice(0, 5).map((q) => q.length)} over={stats.end.over} label={name} />
)

function Reveal({ done }: RoundRevealProps<TrafficData, TrafficMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{endText(done.view, stats.end.over)}</p>
      <div className={css.summary}>
        <div className={css.small}>
          <Final stats={stats} name="L’incrocio alla fine" />
        </div>
        <div>
          <p>
            <span className={card.big}>{passedText(stats.end.gone.length)}</span>
          </p>
          <ul className={css.kinds}>
            {VEHICLES.map((kind) => (
              <li key={kind}>
                <VehicleIcon kind={kind} size={26} />
                <span>
                  <b>{stats.counts.get(kind) ?? 0}</b> {stats.counts.get(kind) === 1 ? KIND_NAMES[kind].one : KIND_NAMES[kind].many}
                </span>
              </li>
            ))}
          </ul>
          <p className={card.soft}>Attesa media {secondsText(stats.wait)}</p>
        </div>
      </div>
    </div>
  )
}

const trafficRounds: RoundGame<TrafficData, TrafficMove> = {
  bare: true,
  stepLabel: () => 'Incrocio',
  stepDetail: ({ view, move }) => passedText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(trafficRounds)

const Practice = makePractice<TrafficData, TrafficData, TrafficMove>(trafficRounds, {
  generate: () => generateTrafficData(),
  view: (data) => data,
  limitsMs: () => [TRAFFIC_LIMIT_MS],
  outcome: ([done]) => passedText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altro traffico',
})

// ---------------------------------------------------------------- Lo schemino

const at = (n: number, kind: Kind, lane: number, pos: number, held = false) => ({ n, kind, lane, pos, held })
const LESSONS = [
  {
    text: 'Un tocco e si ferma',
    view: [-3.4, -8.6, 6.4, 6.4],
    cars: [at(1, 'auto', 0, 3_100, true), at(4, 'auto', 2, 4_700), at(3, 'bici', 3, 2_500)],
    over: null,
    outside: [],
  },
  {
    text: 'I pedoni non si fermano',
    view: [-3.2, -2.9, 6.4, 6.4],
    cars: [at(5, 'persona', 5, 5_100), at(7, 'persona', 5, 4_100), at(2, 'auto', 1, 7_700, true)],
    over: null,
    outside: [],
  },
  {
    text: 'Uno scontro e finisce',
    view: [-3.2, -7.2, 6.4, 6.4],
    cars: [at(0, 'auto', 1, 13_300), at(4, 'kart', 2, 6_300)],
    over: { why: 'scontro', a: 0, b: 4 },
    outside: [],
  },
] as const
function Guide() {
  // Mentre si leggono le regole si prepara la scena: quando si comincia è già pronta.
  useEffect(() => void loadScene(), [])
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {LESSONS.map(({ text, view, cars, over, outside }, i) => (
          <li key={text}>
            <div className={css.guide}>
              <Plan view={view} cars={cars} over={over} outside={outside} label={text} />
              {i === 0 && <Hand className={css.finger} size={28} strokeWidth={2.4} aria-hidden="true" />}
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<TrafficMove>

function Comparison({ results }: { results: VisibleResults<TrafficData, TrafficMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="Com’è finita">
        <h3>Com’è finita</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <Final stats={mine} name={`L’incrocio di ${nameOf(entry)} alla fine`} />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{endText(data, mine.end.over)}</span>
                </figcaption>
                <dl className={css.stats}>
                  <div>
                    <dt>Attesa media</dt>
                    <dd>{secondsText(mine.wait)}</dd>
                  </div>
                  <div>
                    <dt>Durata</dt>
                    <dd>{Math.round(mine.time / 1000)} s</dd>
                  </div>
                </dl>
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'veicolo' : 'veicoli' })}
        detail={(entry: Entry) => `attesa media ${secondsText(stats.get(entry.player.id)?.wait ?? 0)}`}
      />
    </>
  )
}

export const trafficClient: ClientGame<TrafficData, TrafficMove, TrafficData, TrafficMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: passedText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di veicoli vince chi li ha fatti aspettare meno.',
}
