import { Hand } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  countMarbles,
  distanceMm,
  generateMarbleData,
  MARBLES,
  MARBLES_LIMIT_MS,
  MAX_SPEED,
  replay,
  rollShot,
  TICK_MS,
  totalMmOf,
  validShot,
  type Marble,
  type MarbleData,
  type MarbleMove,
  type Point,
  type Roll,
  type Shot,
} from '../../../../shared/marbles.ts'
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
import css from './marblesClient.module.css'
import { aimFromScreen, Track, type Aim, type DrawnMarble } from './Track.tsx'

/** Quando l'ultima biglia si ferma si resta un attimo a guardare. */
const END_PAUSE_MS = 1_800
const NO_MOVE: MarbleMove = { shots: [] }
/** Quanto si trascina, rispetto all'altezza della pista, per la spinta più forte. */
const FULL_PULL = 0.42
/** Sotto questi pixel il trascinamento non conta: si è solo toccato. */
const MIN_PULL_PX = 14
const MIN_SPEED = 1.5
/** Più di così di lato non si tira. */
const MAX_SIDE = 1.3

const cm = (mm: number) => `${(mm / 10).toFixed(1).replace('.', ',')} cm`
const totalOf = (data: MarbleData, marbles: (Marble | undefined)[], count = MARBLES) =>
  Array.from({ length: count }, (_, i) => distanceMm(data, marbles[i])).reduce((s, d) => s + d, 0)
const scoreOf = (data: MarbleData, move: MarbleMove | null) => countMarbles(data, move ?? NO_MOVE)?.score ?? 0
const endOf = (data: MarbleData, move: MarbleMove | null) => replay(data, move ?? NO_MOVE)?.marbles ?? []
const drawn = (marbles: Marble[], color: string): DrawnMarble[] =>
  marbles.flatMap((m, i) => (m.out ? [] : [{ x: m.x, y: m.y, color, key: i }]))
/** La biglia più vicina, o un testo se non ce n'è nessuna sulla pista. */
function closestText(data: MarbleData, marbles: Marble[]) {
  const best = Math.min(...marbles.filter((m) => !m.out).map((m) => distanceMm(data, m)))
  return Number.isFinite(best) ? `la più vicina a ${cm(best)}` : 'nessuna biglia sulla pista'
}

/** Dal trascinamento alla spinta: tirando indietro la biglia parte dall'altra parte, più forte quanto più si tira. */
function shotFrom(dx: number, dy: number, height: number): { shot: Shot; aim: Aim } | null {
  const pull = Math.sqrt(dx * dx + dy * dy)
  if (pull < MIN_PULL_PX) return null
  let [wx, wy] = aimFromScreen(-dx, -dy)
  if (wy <= 0) return null
  // Non troppo di lato: la biglia deve andare verso il fondo.
  const angle = Math.max(-MAX_SIDE, Math.min(MAX_SIDE, Math.atan2(wx, wy)))
  ;[wx, wy] = [Math.sin(angle), Math.cos(angle)]
  const power = Math.min(1, pull / (height * FULL_PULL))
  const speed = MIN_SPEED + power * (MAX_SPEED - MIN_SPEED)
  const shot: Shot = [Math.round(wx * speed * 100), Math.round(wy * speed * 100)]
  return validShot(shot) ? { shot, aim: { dir: [wx, wy] as Point, power } } : null
}

/** Un cambio di velocità più grande di così, in uno scatto, è un urto (l'attrito toglie molto meno). */
const KNOCK = 0.35

/** Uno scatto con i suoi rumori: due biglie che si toccano, una sul legno, una nella canaletta. */
function stepAloud(roll: Roll) {
  const before = roll.marbles.map((m) => ({ ...m }))
  roll.step()
  const jolts = roll.marbles.map((m, i) => Math.hypot(m.vx - before[i]!.vx, m.vy - before[i]!.vy))
  const struck = jolts.filter((jolt) => jolt > KNOCK)
  if (roll.marbles.some((m, i) => m.out && !before[i]!.out)) play('marbles.gutter')
  else if (struck.length) play(struck.length > 1 ? 'marbles.clack' : 'marbles.wood', { level: 0.25 + Math.max(...struck) / 10 })
}

/** Si trascina all'indietro dalla biglia (o da dove si vuole) e si lascia: la biglia rotola. Cinque volte. */
function Play({ current, error, color, onMove }: RoundPlayProps<MarbleData, MarbleMove>) {
  const data = current.view
  const sender = useRoundSender<MarbleMove>(onMove, current.endsAt, error)
  const shots = useRef<Shot[]>([])
  const [rest, setRest] = useState<Marble[]>([])
  const roll = useRef<{ roll: Roll; from: number } | null>(null)
  const [, setFrame] = useState(0)
  const [aim, setAim] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null)
  const [toast, setToast] = useState<{ text: string; key: number } | null>(null)
  const [over, setOver] = useState(false)
  const stage = useRef<HTMLDivElement>(null)

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const rolling = roll.current !== null
  useEffect(() => {
    if (!rolling) return
    let id = requestAnimationFrame(function tick() {
      const live = roll.current
      if (!live) return
      const due = (performance.now() - live.from) / TICK_MS
      while (!live.roll.done && live.roll.tick < due) stepAloud(live.roll)
      if (live.roll.done) {
        const end = live.roll.marbles
        roll.current = null
        setRest(end)
        const thrown = end.at(-1)!
        const lost = end.filter((m) => m.out).length - rest.filter((m) => m.out).length
        if (thrown.out || lost > 0) setToast({ text: lost > 1 ? 'Due nella canaletta!' : 'Nella canaletta!', key: end.length })
        else {
          const mm = distanceMm(data, thrown)
          setToast({ text: cm(mm), key: end.length })
          play('marbles.stop', { n: mm < 40 ? 3 : mm < 100 ? 2 : mm < 220 ? 1 : 0 })
        }
        if (end.length >= MARBLES) {
          setOver(true)
          play('game.right', { n: 1, after: 500 })
          sender.sendAfter({ shots: shots.current }, END_PAUSE_MS)
        }
        return
      }
      setFrame((n) => n + 1)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [rolling]) // eslint-disable-line react-hooks/exhaustive-deps

  const canAim = !rolling && !over && shots.current.length < MARBLES
  const heightOf = () => stage.current?.clientHeight || 400
  const planned = aim && shotFrom(aim.dx, aim.dy, heightOf())

  const down = (event: PointerEvent<HTMLDivElement>) => {
    if (!canAim) return
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Un tocco finto, senza dito vero da seguire: va bene lo stesso.
    }
    setAim({ x: event.clientX, y: event.clientY, dx: 0, dy: 0 })
  }
  const move = (event: PointerEvent<HTMLDivElement>) => {
    if (aim) setAim({ ...aim, dx: event.clientX - aim.x, dy: event.clientY - aim.y })
  }
  const up = (event: PointerEvent<HTMLDivElement>) => {
    if (!aim) return
    const plan = shotFrom(event.clientX - aim.x, event.clientY - aim.y, heightOf())
    setAim(null)
    if (!plan || !canAim) return
    shots.current = [...shots.current, plan.shot]
    sender.latest.current = { shots: shots.current }
    setToast(null)
    play('marbles.launch', { level: 0.4 + 0.6 * plan.aim.power })
    roll.current = { roll: rollShot(data, rest, plan.shot), from: performance.now() }
    setFrame((n) => n + 1)
  }

  const live = roll.current?.roll.marbles ?? rest
  const thrown = shots.current.length
  const next = Math.min(MARBLES, thrown + (rolling ? 0 : 1))
  return (
    <div className={css.play}>
      <NightFair
        fill
        groundInset={20}
        sign={
          <>
            <span className={css.sign}>
              <span>
                Biglia <b className={css.count}>{next}</b> di {MARBLES}
              </span>
              <span className={css.dots} aria-hidden="true">
                {Array.from({ length: MARBLES }, (_, i) => (
                  <i key={i} style={i >= thrown ? { background: color } : undefined} />
                ))}
              </span>
            </span>
            <FormError message={error} />
          </>
        }
      >
        <div
          ref={stage}
          className={canAim ? `${css.stage} ${css.aiming}` : css.stage}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={() => setAim(null)}
        >
          <Track
            data={data}
            marbles={drawn(live, color)}
            ready={canAim ? color : null}
            aim={planned?.aim ?? null}
            lines={over}
            label={`La pista: biglia ${next} di ${MARBLES}`}
          />
          {thrown > 0 && (
            <p className={css.total}>
              In tutto <b>{cm(totalOf(data, live, thrown))}</b>
            </p>
          )}
          {toast && !rolling && (
            <p key={toast.key} className={css.toast}>
              {toast.text}
            </p>
          )}
          {over && <p className={css.done}>Fatto!</p>}
          <p className={thrown === 0 && !aim ? css.hint : `${css.hint} ${css.gone}`} aria-hidden="true">
            <Hand size={22} strokeWidth={2.4} /> Trascina giù e lascia
          </p>
        </div>
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Le partite già fatte

function Reveal({ done, color }: RoundRevealProps<MarbleData, MarbleMove>) {
  const end = endOf(done.view, done.move)
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Track data={done.view} marbles={drawn(end, color)} lines label="Dove si sono fermate le tue biglie" />
      </div>
      <p className={card.title}>Le biglie sono ferme</p>
      <p>
        <span className={card.big}>{cm(totalMmOf(scoreOf(done.view, done.move)))}</span>{' '}
        <span className={card.soft}>in tutto, {closestText(done.view, end)}</span>
      </p>
    </div>
  )
}

const marblesRounds: RoundGame<MarbleData, MarbleMove> = {
  bare: true,
  stepLabel: () => 'Biglie',
  stepDetail: ({ view, move }) => cm(totalMmOf(scoreOf(view, move))),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(marblesRounds)

const Practice = makePractice<MarbleData, MarbleData, MarbleMove>(marblesRounds, {
  generate: () => generateMarbleData(),
  view: (data) => data,
  limitsMs: () => [MARBLES_LIMIT_MS],
  outcome: ([done]) => `${cm(totalMmOf(done ? scoreOf(done.view, done.move) : 0))} in tutto`,
  retryLabel: 'Riprova su un’altra pista',
})

// ---------------------------------------------------------------- Lo schemino

const GUIDE_DATA: MarbleData = { target: [0.4, 10.4], obstacles: [{ kind: 'paletto', at: [0.3, 7] }] }
const GUIDE: { text: string; node: (color: string) => ReactNode }[] = [
  {
    text: 'Trascina indietro',
    node: (color) => (
      <>
        <Track
          data={GUIDE_DATA}
          marbles={[]}
          ready={color}
          aim={{ dir: [0.28, 0.96], power: 0.6 }}
          focus={[-2.6, -0.3, 2.6, 4.4]}
          label="Si tira indietro e la biglia parte in avanti"
        />
        <Hand className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />
      </>
    ),
  },
  {
    text: 'Usa sponde e urti',
    node: (color) => (
      <Track
        data={GUIDE_DATA}
        marbles={[{ x: 0.9, y: 9.9, color, key: 1 }]}
        path={[
          [0, 0.7],
          [2.72, 5.2],
          [0.9, 9.9],
        ]}
        focus={[-3.4, 2.2, 3.4, 12.2]}
        label="Una biglia che rimbalza sulla sponda"
      />
    ),
  },
  {
    text: 'Vicino al centro',
    node: (color) => (
      <Track
        data={GUIDE_DATA}
        marbles={[
          { x: 0.55, y: 10.25, color, key: 1 },
          { x: -0.3, y: 10.9, color, key: 2 },
          { x: 1.3, y: 9.5, color, key: 3 },
        ]}
        lines
        focus={[-1.8, 8.2, 2.6, 12.4]}
        label="Si misura quanto è lontana ogni biglia dal centro"
      />
    ),
  },
]
function Guide() {
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, node }) => (
          <li key={text}>
            <div className={css.guide}>{node('#ff8270')}</div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<MarbleMove>

function Comparison({ results }: { results: VisibleResults<MarbleData, MarbleMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const ends = useMemo(() => new Map(entries.map((e) => [e.player.id, endOf(data, e.move ?? null)])), [entries, data])
  return (
    <>
      <section className={card.section} aria-label="Le biglie">
        <h3>Le biglie</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const end = ends.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <Track data={data} marbles={drawn(end, colorOf(entry))} lines label={`Le biglie di ${nameOf(entry)}`} />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{closestText(data, end)}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: cm(totalMmOf(entry.score)).replace(' cm', ''), unit: 'cm' })}
        detail={(entry: Entry) => closestText(data, ends.get(entry.player.id) ?? [])}
      />
    </>
  )
}

export const marblesClient: ClientGame<MarbleData, MarbleMove, MarbleData, MarbleMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => cm(totalMmOf(score)),
  moveName: { one: 'pista', many: 'piste' },
  tiebreakNote: 'A parità di centimetri vince chi ha la biglia più vicina al centro.',
}
