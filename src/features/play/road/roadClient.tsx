import { Hand } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  aheadOf,
  countRoad,
  drive,
  firstFrom,
  generateRoadData,
  landed,
  MAX_TURNS,
  ROAD_LIMIT_MS,
  START,
  step,
  TICK_MS,
  type Kind,
  type Lane,
  type RoadData,
  type RoadMove,
  type Trip,
} from '../../../../shared/road.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { GAME_WORDS } from '../games/words.ts'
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
import { LOOK_LONG } from './look.ts'
import { Road, Sky } from './Road.tsx'
import type { Aim, Film } from './RoadScene.tsx'
import css from './roadClient.module.css'

const loadScene = () => import('./RoadScene.tsx')
const RoadScene = lazy(loadScene)

/** Ogni quanti metri c'è un traguardo: lì cambia anche il paesaggio. */
const MARK = LOOK_LONG
/** Dopo lo schianto si resta un attimo a guardare. */
const END_PAUSE_MS = 1_300
const NO_MOVE: RoadMove = { turns: [] }

const metresText = GAME_WORDS.strada.score
const metresOf = (data: RoadData, move: RoadMove | null) => countRoad(data, move ?? NO_MOVE)?.score ?? 0
const HIT_TEXT: Record<Kind, string> = {
  coni: 'contro i coni',
  transenna: 'contro una transenna',
  gomme: 'contro le gomme',
  furgone: 'contro un furgone',
  taxi: 'contro un taxi',
  pallone: 'contro un pallone',
}
const hitText = (hit: Kind | null) => (hit ? HIT_TEXT[hit] : 'fino in fondo alla strada')

const KEYS: Record<string, -1 | 1> = { ArrowLeft: -1, a: -1, A: -1, ArrowRight: 1, d: 1, D: 1 }

/** I suoni di quello che è appena successo. */
function sounds({ obstacles }: RoadData, was: Trip, is: Trip) {
  const marks = Math.floor(is.y / MARK)
  if (marks > Math.floor(was.y / MARK)) play('game.mark', { n: marks - 1 })
  // Un ostacolo superato fischia di fianco, dalla sua parte.
  const i = firstFrom(obstacles, was.y)
  const passed = obstacles[i]
  if (passed && passed[2] < is.y) play('road.pass', { pan: (passed[1] - is.x) * 0.4 })
  const taxi = obstacles[firstFrom(obstacles, is.y)]
  if (taxi?.[0] === 'taxi' && aheadOf(taxi, was.y) > 50 && aheadOf(taxi, is.y) <= 50) play('road.horn')
}

/** La macchina va nella corsia dove sta il dito, che la tocchi o ci arrivi trascinando. */
function Play({ current, error, color, onMove }: RoundPlayProps<RoadData, RoadMove>) {
  const data = current.view
  const me = useCurrentUser()
  const sender = useRoundSender<RoadMove>(onMove, current.endsAt, error)
  /** Quello che la scena legge a ogni fotogramma: così si muove tutto senza ridisegnare la pagina. */
  const film = useRef<Film>({ before: START, after: START, part: 1, crashed: null, chosen: null })
  const aim = useRef<Aim | null>(null)
  /** La corsia scelta, e il dito che la sceglie: vale l'ultimo appoggiato. */
  const wanted = useRef<Lane>(START.lane)
  const held = useRef<{ id: number; lane: Lane } | null>(null)
  const [metres, setMetres] = useState(0)
  const [moved, setMoved] = useState(0)
  const [end, setEnd] = useState<{ hit: Kind | null } | null>(null)
  /** Si parte quando la strada si vede, non mentre si sta ancora caricando. */
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const ready = useCallback(() => setStartedAt((known) => known ?? Date.now()), [])

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    if (startedAt === null) return
    const turns: number[] = []
    let last = 0
    let over: number | null = null
    let id = requestAnimationFrame(function tick() {
      const time = Date.now()
      const f = film.current
      const due = (time - startedAt) / TICK_MS
      while (over === null && f.after.tick + 1 <= due) {
        const was = f.after
        let { lane } = was
        if (wanted.current !== lane && turns.length < MAX_TURNS) {
          play('road.swerve', { pan: (wanted.current - 1) * 0.5 })
          lane = wanted.current
          turns.push((was.tick - last) * 4 + lane)
          last = was.tick
          setMoved(turns.length)
          sender.latest.current = { turns: [...turns] }
        }
        f.before = was
        f.after = step(data, was, lane)
        sounds(data, was, f.after)
        if (landed(f.after)) {
          over = time
          const { hit } = f.after
          setEnd({ hit })
          if (hit) play('road.crash')
          play(hit ? 'game.over' : 'game.win', { after: hit ? 600 : 0 })
          sender.sendAfter({ turns: [...turns] }, END_PAUSE_MS)
        }
      }
      f.part = over === null ? Math.max(0, Math.min(1, due - f.after.tick)) : 1
      if (over !== null) {
        f.chosen = null
        if (f.after.hit) f.crashed = time - over
      }
      setMetres(Math.floor(f.after.y))
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const side = KEYS[event.key]
      if (!side) return
      event.preventDefault()
      if (!event.repeat) wanted.current = Math.max(0, Math.min(2, wanted.current + side)) as Lane
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const point = (next: { id: number; lane: Lane } | null) => {
    held.current = next
    film.current.chosen = next && !end ? next.lane : null
    if (next) wanted.current = next.lane
  }
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    // Così il dito si segue anche se esce dallo schermo di gioco.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Un dito già sparito: non importa.
    }
    const lane = aim.current?.(event.clientX, event.clientY, null)
    if (lane !== undefined) point({ id: event.pointerId, lane })
  }
  const slide = (event: PointerEvent<HTMLDivElement>) => {
    const { current: mine } = held
    if (mine?.id !== event.pointerId) return
    const lane = aim.current?.(event.clientX, event.clientY, mine.lane)
    if (lane !== undefined && lane !== mine.lane) point({ id: event.pointerId, lane })
  }
  const lift = (event: PointerEvent<HTMLDivElement>) => {
    if (held.current?.id === event.pointerId) point(null)
  }

  return (
    <div
      className={css.play}
      onPointerDown={touch}
      onPointerMove={slide}
      onPointerUp={lift}
      onPointerCancel={lift}
      onLostPointerCapture={lift}
    >
      <div className={css.back}>
        {/* Il cielo cambia piano: basta ridisegnarlo ogni pochi metri. */}
        <Sky y={metres - (metres % 4)} />
      </div>
      <div className={css.scene} role="img" aria-label={`La strada: ${metresText(metres)}`}>
        <Suspense fallback={null}>
          <RoadScene data={data} film={film} aim={aim} mark={MARK} color={color} shape={me.avatar.shape} onReady={ready} />
        </Suspense>
      </div>
      <div className={css.top}>
        <p className={css.sign}>
          <b className={css.count}>{metres}</b> {metres === 1 ? 'metro' : 'metri'}
        </p>
        {end && <p className={css.crash}>{end.hit ? 'Sbam!' : 'In fondo alla strada!'}</p>}
        <FormError message={error} />
      </div>
      <p className={moved < 2 && metres < 150 && !end ? css.hint : `${css.hint} ${css.gone}`} aria-hidden="true">
        <Hand size={24} strokeWidth={2.4} />
        Tocca una corsia
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- I viaggi già fatti

function filmOf(data: RoadData, move: RoadMove) {
  const trace: Trip[] = []
  drive(data, move, (trip) => trace.push(trip))
  return trace
}

type StillProps = { data: RoadData; film: Trip[]; tick: number; label: string; color: string; shape: AvatarShape }
/** Il viaggio a un certo scatto; dopo l'ultimo si vede lo schianto. */
function Still({ data, film, tick, label, color, shape }: StillProps) {
  const end = film.length - 1
  const trip = film[Math.max(0, Math.min(end, Math.floor(tick)))]!
  return (
    <Road
      data={data}
      trip={trip}
      color={color}
      shape={shape}
      label={label}
      crashed={trip.hit && tick > end ? (tick - end) * TICK_MS : null}
    />
  )
}

function Reveal({ done, color }: RoundRevealProps<RoadData, RoadMove>) {
  const me = useCurrentUser()
  const film = useMemo(() => filmOf(done.view, done.move ?? NO_MOVE), [done])
  const { hit } = film.at(-1)!
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Still data={done.view} film={film} tick={film.length} color={color} shape={me.avatar.shape} label="Dove ti sei fermato" />
      </div>
      <p className={card.title}>{hit ? 'Sbam!' : 'In fondo alla strada!'}</p>
      <p>
        <span className={card.big}>{metresText(metresOf(done.view, done.move))}</span> <span className={card.soft}>{hitText(hit)}</span>
      </p>
    </div>
  )
}

const roadRounds: RoundGame<RoadData, RoadMove> = {
  bare: true,
  stepLabel: () => 'Viaggio',
  stepDetail: ({ view, move }) => metresText(metresOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(roadRounds)

const Practice = makePractice<RoadData, RoadData, RoadMove>(roadRounds, {
  generate: () => generateRoadData(),
  view: (data) => data,
  limitsMs: () => [ROAD_LIMIT_MS],
  outcome: ([done]) => metresText(done ? metresOf(done.view, done.move) : 0),
  retryLabel: 'Riprova su un’altra strada',
})

// ---------------------------------------------------------------- Lo schemino

const lesson = (obstacles: RoadData['obstacles']): RoadData => ({ obstacles, pace: { start: 20, gain: 0, half: 1 } })
/** Un punto del lungomare dove la strada è quasi dritta. */
const SPOT = 20
const GUIDE: { text: string; data: RoadData; trip: Partial<Trip>; chosen?: Lane; hit?: boolean }[] = [
  { text: 'Tocca e vai', data: lesson([]), trip: { x: 1.45, lane: 2 }, chosen: 2 },
  {
    text: 'Schiva tutto',
    data: lesson([
      ['coni', 1, SPOT + 9],
      ['furgone', 2, SPOT + 22],
    ]),
    trip: { x: 0, lane: 0 },
  },
  { text: 'Non urtare', data: lesson([['transenna', 1, SPOT + 2]]), trip: { x: 1, hit: 'transenna' }, hit: true },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  // Mentre si leggono le regole si prepara la scena: quando si comincia è già pronta.
  useEffect(() => void loadScene(), [])
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, data, trip, chosen, hit }) => (
          <li key={text}>
            <div className={css.guide}>
              <Road
                data={data}
                trip={{ ...START, y: SPOT, ...trip }}
                color="#ff8270"
                shape={shape}
                chosen={chosen ?? null}
                crashed={hit ? 400 : null}
                label={text}
              />
              {chosen !== undefined && <Hand className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />}
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<RoadMove>
/** Quanto dura il filmato della fine, in scatti. */
const CLIP_TICKS = 300

function Comparison({ results }: { results: VisibleResults<RoadData, RoadMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const films = useMemo(
    () => new Map(entries.flatMap((e): [string, Trip[]][] => (e.move ? [[e.player.id, filmOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sullo schianto.
  const [played, setPlayed] = useState<number | null>(null)
  const playing = played !== null
  const length = CLIP_TICKS * TICK_MS + END_PAUSE_MS

  useEffect(() => {
    if (!playing) return
    const from = Date.now()
    let id = requestAnimationFrame(function tick() {
      const ms = Date.now() - from
      setPlayed(ms < length ? ms : null)
      if (ms < length) id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [playing, length])

  return (
    <>
      <section className={card.section} aria-label="Gli ultimi metri">
        <h3>Gli ultimi metri</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const film = films.get(entry.player.id)!
            const end = film.length - 1
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <Still
                    data={data}
                    film={film}
                    tick={played === null ? end + 1 : Math.max(0, end - CLIP_TICKS) + played / TICK_MS}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    label={`La fine del viaggio di ${nameOf(entry)}`}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{hitText(film[end]!.hit)}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <Button variant="secondary" onClick={() => setPlayed(0)} disabled={playing}>
          {playing ? 'Guarda…' : 'Rivedi gli ultimi metri'}
        </Button>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'metro' : 'metri' })}
        detail={(entry: Entry) => hitText(films.get(entry.player.id)?.at(-1)?.hit ?? null)}
      />
    </>
  )
}

export const roadClient: ClientGame<RoadData, RoadMove, RoadData, RoadMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di metri si è pari merito.',
}
