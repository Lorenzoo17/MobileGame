import { Hand, Heart, Magnet } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  centresOf,
  countMagnets,
  generateMagnetsData,
  HEARTS,
  landed,
  MAGNETS_LIMIT_MS,
  MAX_TURNS,
  pointsOf,
  ringsOf,
  roll,
  startOf,
  step,
  TICK_MS,
  type Ball,
  type MagnetsData,
  type MagnetsMove,
  type Pull,
} from '../../../../shared/magnets.ts'
import { Button } from '../../../components/Button.tsx'
import { play } from '../../../audio/engine.ts'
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
import { Machine } from './Machine.tsx'
import css from './magnetsClient.module.css'

/** Finiti i cuori si resta un attimo a guardare la pallina che cade. */
const END_PAUSE_MS = 1_500
const NO_MOVE: MagnetsMove = { turns: [] }

const pointsText = GAME_WORDS.magneti.score
const ringsText = (n: number) => `${n} ${n === 1 ? 'anello' : 'anelli'}`
const centresText = (n: number) => `${n} ${n === 1 ? 'centro' : 'centri'}`
const scoreOf = (data: MagnetsData, move: MagnetsMove | null) => countMagnets(data, move ?? NO_MOVE)?.score ?? 0

/** 1 il magnete di sinistra, 2 quello di destra. */
const KEYS: Record<string, 1 | 2> = { ArrowLeft: 1, a: 1, A: 1, ArrowRight: 2, d: 2, D: 2 }

type Frame = {
  ball: Ball
  before: Ball
  /** Quanto del prossimo scatto è già passato. */
  part: number
  presses: number
}

/** Fra uno scatto e l'altro la pallina si disegna a metà strada: sugli schermi più veloci non va a singhiozzo. */
const between = (a: Ball, b: Ball, t: number): Ball => ({
  ...b,
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  eye: a.eye + (b.eye - a.eye) * t,
})

/** I suoni di quello che è appena successo. */
function sounds(data: MagnetsData, was: Ball, is: Ball) {
  if (is.passed.length > was.passed.length) {
    const how = is.passed.at(-1)!
    if (how < 0) play('magnet.miss')
    else play(centresOf(is) > centresOf(was) ? 'magnet.centre' : 'magnet.ring', { n: ringsOf(is) % 8 })
    const tens = Math.floor(ringsOf(is) / 10)
    if (tens > Math.floor(ringsOf(was) / 10)) play('game.mark', { n: tens - 1 })
  }
  if (is.hit.tick !== was.hit.tick) {
    const kind = data.things[is.hit.thing]![0]
    play(kind === 'riccio' ? 'magnet.spike' : kind === 'fungo' ? 'magnet.bounce' : 'magnet.clank')
  }
}

/** Si gioca da soli: ogni metà dello schermo accende il magnete di quel lato. */
function Play({ current, error, color, onMove }: RoundPlayProps<MagnetsData, MagnetsMove>) {
  const data = current.view
  const me = useCurrentUser()
  const startedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<MagnetsMove>(onMove, current.endsAt, error)
  const [frame, setFrame] = useState<Frame>(() => ({ ball: startOf(), before: startOf(), part: 1, presses: 0 }))
  const live = useRef(frame)
  /** Il lato di ogni dito (o tasto) giù; tapped: i lati toccati e forse già lasciati, fra uno scatto e l'altro. */
  const fingers = useRef({ down: new Map<number | string, 1 | 2>(), tapped: 0 })
  const [end, setEnd] = useState<{ lost: boolean; at: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    const turns: number[] = []
    let last = 0
    let over = false
    let id = requestAnimationFrame(function tick() {
      const time = Date.now()
      const f = { ...live.current }
      const due = (time - startedAt) / TICK_MS
      while (!over && f.ball.tick + 1 <= due) {
        const was = f.ball
        let want = fingers.current.tapped
        for (const side of fingers.current.down.values()) want |= side
        fingers.current.tapped = 0
        let { pull } = was
        if (want !== pull && turns.length < MAX_TURNS - 1) {
          if (want & ~pull) {
            f.presses++
            play('magnet.on')
          }
          pull = want as Pull
          turns.push((was.tick - last) * 4 + pull)
          last = was.tick
          sender.latest.current = { turns: [...turns] }
        }
        f.before = was
        f.ball = step(data, was, pull)
        sounds(data, was, f.ball)
        if (landed(data, f.ball)) {
          over = true
          const lost = f.ball.hearts <= 0
          setEnd({ lost, at: time })
          if (lost) play('magnet.fall')
          play(lost ? 'game.over' : 'game.win', { after: lost ? 700 : 0 })
          sender.sendAfter({ turns: [...turns] }, END_PAUSE_MS)
        }
      }
      f.part = over ? 1 : Math.max(0, Math.min(1, due - f.ball.tick))
      live.current = f
      setFrame(f)
      setNow(time)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const side = KEYS[event.key]
      if (!side) return
      event.preventDefault()
      if (event.repeat) return
      fingers.current.down.set(event.key, side)
      fingers.current.tapped |= side
    }
    const release = (event: KeyboardEvent) => fingers.current.down.delete(event.key)
    // Cambiando finestra il tasto si alza altrove: meglio lasciare tutto.
    const leave = () => fingers.current.down.clear()
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', leave)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
      window.removeEventListener('blur', leave)
    }
  }, [])

  const sideOf = (event: PointerEvent<HTMLDivElement>): 1 | 2 => {
    const box = event.currentTarget.getBoundingClientRect()
    return event.clientX < box.left + box.width / 2 ? 1 : 2
  }
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    // Così si sente quando il dito si alza anche fuori dallo schermo di gioco.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Un dito già sparito: non importa.
    }
    const side = sideOf(event)
    fingers.current.down.set(event.pointerId, side)
    fingers.current.tapped |= side
  }
  /** Il dito può scivolare da un lato all'altro senza alzarsi. */
  const slide = (event: PointerEvent<HTMLDivElement>) => {
    if (fingers.current.down.has(event.pointerId)) fingers.current.down.set(event.pointerId, sideOf(event))
  }
  const lift = (event: PointerEvent<HTMLDivElement>) => fingers.current.down.delete(event.pointerId)

  const { ball } = frame
  const points = pointsOf(ball)
  return (
    <div
      className={css.play}
      onPointerDown={touch}
      onPointerMove={slide}
      onPointerUp={lift}
      onPointerCancel={lift}
      onLostPointerCapture={lift}
    >
      <Machine
        data={data}
        ball={between(frame.before, ball, frame.part)}
        color={color}
        shape={me.avatar.shape}
        fallen={end?.lost ? now - end.at : null}
        label={`La macchina: ${pointsText(points)}, ${ringsText(ringsOf(ball))}`}
      />
      <div className={css.top}>
        <p className={css.sign}>
          <span>
            <b className={css.count}>{points}</b> {points === 1 ? 'punto' : 'punti'}
          </span>
          <span className={css.hearts} role="img" aria-label={`${ball.hearts} cuori su ${HEARTS}`}>
            {Array.from({ length: HEARTS }, (_, i) => (
              <Heart key={i} size={20} strokeWidth={2.6} className={i < ball.hearts ? '' : css.lost} />
            ))}
          </span>
        </p>
        {end && <p className={css.crash}>{end.lost ? 'Cuori finiti!' : 'Fino in fondo!'}</p>}
        <FormError message={error} />
      </div>
      <div className={css.pads} aria-hidden="true">
        {([1, 2] as const).map((side) => (
          <span key={side} className={`${css.pad} ${ball.pull & side && !end ? css.pressed : ''}`}>
            <Magnet strokeWidth={2.4} />
          </span>
        ))}
        <p className={frame.presses < 4 && !end ? css.hint : `${css.hint} ${css.gone}`}>
          <Hand size={24} strokeWidth={2.4} />
          Tieni premuto un lato
        </p>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Le discese già fatte

function filmOf(data: MagnetsData, move: MagnetsMove) {
  const trace: Ball[] = []
  roll(data, move, (b) => trace.push(b))
  return trace
}

type StillProps = { data: MagnetsData; film: Ball[]; tick: number; label: string; color: string; shape: AvatarShape }
/** La discesa a un certo scatto; dopo l'ultimo la pallina cade. */
function Still({ data, film, tick, label, color, shape }: StillProps) {
  const end = film.length - 1
  const ball = film[Math.max(0, Math.min(end, Math.floor(tick)))]!
  const lost = ball.hearts <= 0 && tick >= end
  return (
    <Machine
      near
      data={data}
      ball={ball}
      color={color}
      shape={shape}
      label={label}
      fallen={lost ? Math.min(120, (tick - end) * TICK_MS) : null}
    />
  )
}

function Reveal({ done, color }: RoundRevealProps<MagnetsData, MagnetsMove>) {
  const me = useCurrentUser()
  const film = useMemo(() => filmOf(done.view, done.move ?? NO_MOVE), [done])
  const last = film.at(-1)!
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Still data={done.view} film={film} tick={film.length} color={color} shape={me.avatar.shape} label="Dove è finita la discesa" />
      </div>
      <p className={card.title}>{last.hearts <= 0 ? 'Cuori finiti!' : 'Fino in fondo!'}</p>
      <p>
        <span className={card.big}>{pointsText(pointsOf(last))}</span>{' '}
        <span className={card.soft}>
          {ringsText(ringsOf(last))}, {centresText(centresOf(last))}
        </span>
      </p>
    </div>
  )
}

const magnetsRounds: RoundGame<MagnetsData, MagnetsMove> = {
  bare: true,
  stepLabel: () => 'Discesa',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(magnetsRounds)

const Practice = makePractice<MagnetsData, MagnetsData, MagnetsMove>(magnetsRounds, {
  generate: () => generateMagnetsData(),
  view: (data) => data,
  limitsMs: () => [MAGNETS_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri anelli',
})

// ---------------------------------------------------------------- Lo schemino

const still = { from: 1, to: 1, half: 1 }
const lesson = (more: Partial<MagnetsData>): MagnetsData => ({ hoops: [], things: [], speed: still, ...more })
const GUIDE: { text: string; data: MagnetsData; ball: Partial<Ball>; finger?: boolean }[] = [
  { text: 'Premi: attira', data: lesson({ hoops: [[2.2, 12.7, 1.5]] }), ball: { x: 2.8, pull: 1 }, finger: true },
  {
    text: 'Al centro',
    data: lesson({
      hoops: [
        [4.5, 10, 1.9],
        [5.4, 13.1, 1.8],
      ],
    }),
    ball: { x: 4.5 },
  },
  {
    text: 'Blu: respinge',
    data: lesson({
      things: [
        ['blu', 6.4, 11.6],
        ['riccio', 2.4, 12.2],
      ],
    }),
    ball: { x: 4.4, y: 9.2 },
  },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, data, ball, finger }) => (
          <li key={text}>
            <div className={css.guide}>
              <Machine near data={data} ball={{ ...startOf(), y: 10, eye: 10, ...ball }} color="#ff8270" shape={shape} label={text} />
              {finger && <Hand className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />}
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<MagnetsMove>
/** Quanto dura il filmato della fine, in scatti. */
const CLIP_TICKS = 300

function Comparison({ results }: { results: VisibleResults<MagnetsData, MagnetsMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const films = useMemo(
    () => new Map(entries.flatMap((e): [string, Ball[]][] => (e.move ? [[e.player.id, filmOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sulla fine.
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
      <section className={card.section} aria-label="Gli ultimi anelli">
        <h3>Gli ultimi anelli</h3>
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
                    tick={played === null ? end + 8 : Math.max(0, end - CLIP_TICKS) + played / TICK_MS}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    label={`La fine della discesa di ${nameOf(entry)}`}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{ringsText(ringsOf(film[end]!))}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <Button variant="secondary" onClick={() => setPlayed(0)} disabled={playing}>
          {playing ? 'Guarda…' : 'Rivedi gli ultimi anelli'}
        </Button>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => {
          const last = films.get(entry.player.id)?.at(-1)
          return last ? `${ringsText(ringsOf(last))}, ${centresText(centresOf(last))}` : ''
        }}
      />
    </>
  )
}

export const magnetsClient: ClientGame<MagnetsData, MagnetsMove, MagnetsData, MagnetsMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di punti vince chi ha fatto più centri.',
}
