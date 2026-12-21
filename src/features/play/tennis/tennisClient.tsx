import { Hand } from 'lucide-react'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  BALL_RADIUS,
  clampSpot,
  countTennis,
  FIRST_AT,
  gapAt,
  generateTennisData,
  lifeOf,
  REACH,
  RUN,
  START,
  tennisLimitMs,
  touch,
  type Spot,
  type TennisData,
  type TennisMove,
  type Touch,
} from '../../../../shared/tennis.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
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
import { onGround, sceneAt, TennisCourt, type Player, type Scene } from './TennisCourt.tsx'
import css from './tennisClient.module.css'

/** Persa una pallina, si resta un attimo a guardarla rotolare via. */
const END_PAUSE_MS = 1_300
/** Il campo è largo quasi quanto lo schermo: il giocatore va un po' più in là del dito, così il pollice fa meno strada. */
const DRAG = 1.25
/** Ogni quanto si ricalcola la corsa, anche se lo schermo va più piano. */
const STEP_MS = 8
const SWING_MS = 260

const pointsText = (n: number) => `${n} ${n === 1 ? 'punto' : 'punti'}`
const stepsText = (gap: number) => `${gap.toFixed(1).replace('.', ',')} passi`

/** L'avversario della fiera: viola, o giallo se viola somiglia troppo a chi gioca. */
const RIVAL = { color: '#b9a5ff', shape: 'fantasma' } as const

const NO_MOVE: TennisMove = { hits: [], miss: null }

/** Come si vede il proprio giocatore: il saltello mentre corre e la racchettata appena presa la pallina. */
function playerOf(spot: Spot, ran: number, moving: boolean, sinceHit: number, side: 1 | -1) {
  return {
    spot,
    side,
    swing: sinceHit >= 0 ? Math.max(0, 1 - sinceHit / SWING_MS) : 0,
    lift: moving ? Math.abs(Math.sin(ran * 3.2)) * 0.14 : 0,
  }
}

type Frame = {
  t: number
  spot: Spot
  ran: number
  moving: boolean
  hits: Touch[]
  lastHit: { ms: number; spot: Spot; side: 1 | -1 } | null
}

/** Si trascina ovunque: il giocatore segue lo spostamento del dito, correndo al massimo che può. */
function Play({ current, error, color, onMove }: RoundPlayProps<TennisData, TennisMove>) {
  const data = current.view
  const me = useCurrentUser()
  const startedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<TennisMove>(onMove, current.endsAt, error)
  const [frame, setFrame] = useState<Frame>(() => ({
    t: Date.now() - startedAt,
    spot: START,
    ran: 0,
    moving: false,
    hits: [],
    lastHit: null,
  }))
  const live = useRef(frame)
  const goal = useRef<Spot>(START)
  const closest = useRef<{ gap: number; at: Touch } | null>(null)
  const [lost, setLost] = useState(false)
  const finger = useRef<{ id: number; x: number; y: number } | null>(null)
  const svg = useRef<SVGSVGElement>(null)

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let over = false
    let id = requestAnimationFrame(function tick() {
      const now = Date.now() - startedAt
      const f = { ...live.current }
      // A passi piccoli: così la pallina non "salta" il giocatore quando un fotogramma arriva tardi.
      while (f.t < now) {
        const step = Math.min(STEP_MS, now - f.t)
        f.t += step
        const [dx, dy] = [goal.current[0] - f.spot[0], goal.current[1] - f.spot[1]]
        const far = Math.hypot(dx, dy)
        const run = Math.min(far, (RUN * step) / 1000)
        f.moving = far > 0.03
        if (far > 0) f.spot = [f.spot[0] + (dx / far) * run, f.spot[1] + (dy / far) * run]
        f.ran += run
        const shot = data.shots[f.hits.length]
        if (over || !shot) continue
        // Il colpo dell'avversario e il rimbalzo, nel passo in cui succedono.
        const passed = (ms: number) => f.t >= ms && f.t - step < ms
        if (passed(shot.at)) play('tennis.rival', { pan: shot.from[0] / 5 })
        if (passed(shot.at + shot.fly)) play('tennis.bounce', { pan: shot.to[0] / 5 })
        const gap = gapAt(shot, f.t, f.spot)
        if (gap !== null && gap <= REACH) {
          const here = touch(f.t, f.spot)
          const ball = sceneAt(data, f.hits, f.t).ball
          f.hits = [...f.hits, here]
          f.lastHit = { ms: f.t, spot: [ball.x, ball.y], side: ball.x >= f.spot[0] ? 1 : -1 }
          closest.current = null
          play('tennis.hit', { n: f.hits.length, pan: ball.x / 5 })
          sender.latest.current = { hits: f.hits, miss: null }
          if (f.hits.length === data.shots.length) {
            over = true
            play('game.win', { after: 250 })
            sender.sendAfter(sender.latest.current, END_PAUSE_MS)
          }
        } else if (gap !== null && gap < (closest.current?.gap ?? Infinity)) {
          closest.current = { gap, at: touch(f.t, f.spot) }
        }
        if (gap === null && f.t > shot.at + lifeOf(shot)) {
          over = true
          setLost(true)
          play('game.over')
          sender.sendAfter({ hits: f.hits, miss: closest.current?.at ?? null }, END_PAUSE_MS)
        }
      }
      live.current = f
      setFrame(f)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const drag = (event: PointerEvent<HTMLDivElement>) => {
    const from = finger.current
    const matrix = svg.current?.getScreenCTM()
    if (!from || from.id !== event.pointerId || !matrix) return
    const [dx, dy] = onGround((event.clientX - from.x) / matrix.a, (event.clientY - from.y) / matrix.d)
    finger.current = { id: from.id, x: event.clientX, y: event.clientY }
    // Fermandosi sul bordo il punto d'arrivo non va oltre: tornando indietro il giocatore riparte subito.
    goal.current = clampSpot([goal.current[0] + dx * DRAG, goal.current[1] + dy * DRAG])
  }
  const release = (event: PointerEvent) => {
    if (finger.current?.id === event.pointerId) finger.current = null
  }

  const { t, hits, lastHit } = frame
  const scene = sceneAt(data, hits, t)
  const points = hits.length
  const sinceHit = lastHit ? t - lastHit.ms : Infinity
  return (
    <div className={css.play}>
      <NightFair
        fill
        groundInset={26}
        sign={
          <>
            <span className={css.sign}>
              {lost ? (
                'Persa!'
              ) : t < FIRST_AT ? (
                'Pronto?'
              ) : (
                <>
                  <b key={points} className={css.count}>
                    {points}
                  </b>{' '}
                  {points === 1 ? 'punto' : 'punti'}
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
            if (finger.current) return
            event.currentTarget.setPointerCapture(event.pointerId)
            finger.current = { id: event.pointerId, x: event.clientX, y: event.clientY }
          }}
          onPointerMove={drag}
          onPointerUp={release}
          onPointerCancel={release}
        >
          <div className={css.court}>
            <TennisCourt
              svgRef={svg}
              scene={scene}
              me={{
                ...playerOf(frame.spot, frame.ran, frame.moving, sinceHit, lastHit && sinceHit < SWING_MS ? lastHit.side : 1),
                color,
                shape: me.avatar.shape,
              }}
              opponent={rivalOf(color, lost ? t : null)}
              hit={lastHit && { spot: lastHit.spot, ms: sinceHit }}
              label={`Il campo da tennis: ${pointsText(points)}`}
            />
          </div>
        </div>
      </NightFair>
    </div>
  )
}

/** L'avversario saltella contento quando si perde una pallina. */
const rivalOf = (color: string, cheering: number | null) => ({
  color: color === RIVAL.color ? '#ffd43b' : RIVAL.color,
  shape: RIVAL.shape,
  lift: cheering === null ? 0 : Math.abs(Math.sin(cheering / 110)) * 0.35,
})

/** Dov'era il giocatore a un certo momento, sapendo solo dove ha preso le palline: fra una e l'altra corre dritto. */
function spotAt({ hits, miss }: TennisMove, t: number): { spot: Spot; moving: boolean; last: Touch | null } {
  const stops = miss ? [...hits, miss] : hits
  let before = touch(0, START)
  for (const [i, stop] of stops.entries()) {
    if (t < stop[0]) {
      const k = Math.max(0, Math.min(1, (t - before[0]) / ((stop[0] - before[0]) * 0.9 || 1)))
      const e = k * k * (3 - 2 * k)
      const spot: Spot = [(before[1] + (stop[1] - before[1]) * e) / 100, (before[2] + (stop[2] - before[2]) * e) / 100]
      const far = Math.hypot(stop[1] - before[1], stop[2] - before[2])
      return { spot, moving: far > 20 && k > 0.05 && k < 0.95, last: i > 0 ? before : null }
    }
    before = stop
  }
  return { spot: [before[1] / 100, before[2] / 100], moving: false, last: hits.at(-1) ?? null }
}

/** Una partita già giocata, a un certo momento. */
function Still({
  data,
  move,
  t,
  color,
  shape,
  label,
}: { data: TennisData; move: TennisMove; t: number; label: string } & Pick<Player, 'color' | 'shape'>) {
  const { spot, moving, last } = spotAt(move, t)
  const ended = t > endOf(data, move) - END_PAUSE_MS && move.hits.length < data.shots.length
  return (
    <TennisCourt
      scene={sceneAt(data, move.hits, t)}
      me={{ ...playerOf(spot, t / 120, moving, last ? t - last[0] : -1, 1), color, shape }}
      opponent={rivalOf(color, ended ? t : null)}
      label={label}
    />
  )
}

/** Quando finisce il filmato di una partita: un attimo dopo la pallina persa. */
function endOf(data: TennisData, move: TennisMove) {
  const shot = data.shots[Math.min(move.hits.length, data.shots.length - 1)]!
  return shot.at + lifeOf(shot) + END_PAUSE_MS
}

/** Quanti passi mancavano alla pallina persa; null se non c'era modo di vederlo. */
function missedBy(data: TennisData, move: TennisMove) {
  const shot = data.shots[move.hits.length]
  if (!shot || !move.miss) return null
  const gap = gapAt(shot, move.miss[0], [move.miss[1] / 100, move.miss[2] / 100])
  return gap === null ? null : Math.max(0.1, gap - REACH)
}

function Reveal({ done, color }: RoundRevealProps<TennisData, TennisMove>) {
  const me = useCurrentUser()
  const move = done.move ?? NO_MOVE
  const gap = missedBy(done.view, move)
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        {/* Il momento in cui si era più vicini alla pallina persa. */}
        <Still
          data={done.view}
          move={move}
          t={move.miss?.[0] ?? endOf(done.view, move) - END_PAUSE_MS}
          color={color}
          shape={me.avatar.shape}
          label="La pallina persa"
        />
      </div>
      <p className={card.title}>{move.hits.length === done.view.shots.length ? 'Prese tutte!' : 'Pallina persa'}</p>
      <p>
        <span className={card.big}>{pointsText(move.hits.length)}</span>{' '}
        {gap !== null && <span className={card.soft}>ti mancavano {stepsText(gap)}</span>}
      </p>
    </div>
  )
}

const tennisRounds: RoundGame<TennisData, TennisMove> = {
  bare: true,
  stepLabel: () => 'Scambio',
  stepDetail: ({ move }) => pointsText(move?.hits.length ?? 0),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(tennisRounds)

const Practice = makePractice<TennisData, TennisData, TennisMove>(tennisRounds, {
  generate: () => generateTennisData(),
  view: (data) => data,
  limitsMs: (data) => [tennisLimitMs(data)],
  // Fuori dalla sala prove bastano le prime palline, le più lente.
  firstLevel: (data) => ({ shots: data.shots.slice(0, 8) }),
  outcome: ([done]) => {
    const points = done?.move?.hits.length ?? 0
    return done && points === done.view.shots.length ? `Tutte e ${points} le palline!` : pointsText(points)
  },
  retryLabel: 'Riprova con altri tiri',
})

/** Lo schemino: si trascina, si guarda l'ombra, si rimanda. */
const still = (ball: Scene['ball'], opponent: Spot, bounce: Scene['bounce'] = null): Scene => ({
  ball,
  opponent,
  bounce,
  trail: [],
  n: 0,
  sinceShot: 1_000,
})
const GUIDE: { text: string; scene: Scene; spot: Spot; swing: number; hit?: Spot }[] = [
  { text: 'Trascina per correre', scene: still({ x: 0.4, y: -0.6, z: 2.2 }, [-0.9, -4.6]), spot: [1.6, 4.6], swing: 0 },
  { text: 'Segui l’ombra', scene: still({ x: -1.2, y: 2.6, z: 2.6 }, [-0.5, -4.6]), spot: [1.2, 4.4], swing: 0 },
  {
    text: 'Vicino: la rimandi',
    scene: still({ x: -0.1, y: 3.8, z: BALL_RADIUS + 0.5 }, [-0.3, -4.6]),
    spot: [-1, 4.2],
    swing: 0.9,
    hit: [-0.1, 3.8],
  },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, scene, spot, swing, hit }, i) => (
          <li key={text}>
            <div className={css.guide}>
              <TennisCourt
                near
                scene={scene}
                me={{ spot, color: '#ff8270', shape, swing, side: 1, lift: 0 }}
                opponent={rivalOf('', null)}
                hit={hit && { spot: hit, ms: 90 }}
                label={text}
              />
              {i === 0 && <Hand className={css.finger} size={24} strokeWidth={2.4} aria-hidden="true" />}
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

type Entry = ChallengeEntryDto<TennisMove>

/** La fine delle due partite, una accanto all'altra: gli ultimi scambi e la pallina persa. */
function Comparison({ results }: { results: VisibleResults<TennisData, TennisMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  // Quanti ms di filmato sono passati; null: fermo sulla pallina persa.
  const [played, setPlayed] = useState<number | null>(null)
  const clips = shown.map((entry) => {
    const move = entry.move!
    const end = endOf(data, move)
    const start = Math.max(0, data.shots[Math.max(0, Math.min(move.hits.length, data.shots.length - 1) - 2)]!.at - 300)
    return { entry, move, start, end }
  })
  const length = Math.max(0, ...clips.map((c) => c.end - c.start))
  const playing = played !== null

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
      <section className={card.section} aria-label="Gli ultimi scambi">
        <h3>Gli ultimi scambi</h3>
        <div className={css.side}>
          {clips.map(({ entry, move, start, end }) => {
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <Still
                    data={data}
                    move={move}
                    t={played === null ? (move.miss?.[0] ?? end - END_PAUSE_MS) : Math.min(end, start + played)}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    label={`La fine della partita di ${nameOf(entry)}`}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{data.shots[move.hits.length] ? `persa la ${move.hits.length + 1}ª pallina` : 'prese tutte'}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <Button variant="secondary" onClick={() => setPlayed(0)} disabled={playing}>
          {playing ? 'Guarda…' : 'Rivedi gli ultimi scambi'}
        </Button>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => {
          const gap = missedBy(data, entry.move!)
          return gap === null || !countTennis(data, entry.move!) ? 'fine corsa' : `persa per ${stepsText(gap)}`
        }}
      />
    </>
  )
}

export const tennisClient: ClientGame<TennisData, TennisMove, TennisData, TennisMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: pointsText,
  moveName: { one: 'pallina', many: 'palline' },
  tiebreakNote: 'A parità di punti vince chi è arrivato più vicino alla pallina persa.',
}
