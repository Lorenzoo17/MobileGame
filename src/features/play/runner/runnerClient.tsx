import { Hand } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  countRunner,
  generateRunnerData,
  hitOf,
  LENGTH,
  MAX_PRESSES,
  PACE,
  race,
  RUNNER_LIMIT_MS,
  START,
  step,
  TICK_MS,
  type Hit,
  type Runner,
  type RunnerData,
  type RunnerMove,
} from '../../../../shared/runner.ts'
import { Button } from '../../../components/Button.tsx'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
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
import { Course, type Racer } from './Course.tsx'
import css from './runnerClient.module.css'

/** Dopo l'urto si resta un attimo a guardare. */
const END_PAUSE_MS = 1_300
const NO_MOVE: RunnerMove = { presses: [] }

const metresText = (n: number) => `${n} ${n === 1 ? 'metro' : 'metri'}`
const metresOf = (data: RunnerData, move: RunnerMove | null) => countRunner(data, move ?? NO_MOVE)?.score ?? 0
const HIT_TEXT: Record<Hit, string> = {
  riccio: 'contro un riccio',
  staccionata: 'contro una staccionata',
  mucca: 'contro una mucca',
  uccello: 'contro un uccello',
  cassa: 'contro una cassa',
  spine: 'sulle spine',
}
const hitText = (hit: Hit | null) => (hit ? HIT_TEXT[hit] : 'fino al traguardo')

const KEYS = new Set([' ', 'ArrowUp', 'w', 'W'])

type Frame = {
  runner: Runner
  before: Runner
  /** Quanto del prossimo scatto è già passato. */
  part: number
  jumps: number
}

/** Fra uno scatto e l'altro chi corre si disegna a metà strada: sugli schermi più veloci non va a singhiozzo. */
const between = (a: Runner, b: Runner, t: number): Runner => ({ ...b, x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t })

/** Si corre da soli: un tocco fa saltare, e più si tiene premuto più si va in alto. */
function Play({ current, error, color, onMove }: RoundPlayProps<RunnerData, RunnerMove>) {
  const data = current.view
  const me = useCurrentUser()
  const startedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<RunnerMove>(onMove, current.endsAt, error)
  const [frame, setFrame] = useState<Frame>({ runner: START, before: START, part: 1, jumps: 0 })
  const live = useRef(frame)
  /** Il dito (o il tasto) è giù; tapped: è sceso dopo l'ultimo salto, anche se è già risalito. */
  const finger = useRef({ down: false, tapped: false })
  const [crash, setCrash] = useState<{ hit: Hit | null; at: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    const presses: number[] = []
    /** Quando si è premuto l'ultima volta, e quando si è lasciato (o la partenza). */
    let pressedAt = -1
    let mark = 0
    let over = false
    let id = requestAnimationFrame(function tick() {
      const time = Date.now()
      const f = { ...live.current }
      const due = (time - startedAt) / TICK_MS
      while (!over && f.runner.tick + 1 <= due) {
        const t = f.runner.tick
        const pressed = pressedAt >= 0
        let down = false
        let up = false
        if (!pressed && finger.current.tapped && (t > mark || presses.length === 0) && presses.length < MAX_PRESSES - 1) {
          down = true
          finger.current.tapped = false
          presses.push(t - mark)
          pressedAt = t
          f.jumps++
        } else if (pressed && !finger.current.down && t > pressedAt) {
          up = true
          presses.push(t - pressedAt)
          pressedAt = -1
          mark = t
        }
        if (down || up) sender.latest.current = { presses: [...presses] }
        f.before = f.runner
        f.runner = step(data, f.runner, down, up)
        const [was, is] = [f.before, f.runner]
        if (is.on === null && is.vy > 0 && was.vy <= 0) play('runner.jump')
        else if (is.on !== null && was.on === null) play('runner.land')
        const hundreds = Math.floor(is.x / 100)
        if (hundreds > Math.floor(was.x / 100)) play('game.mark', { n: hundreds - 1 })
        const hit = hitOf(data, f.runner)
        if (hit || f.runner.x >= LENGTH) {
          over = true
          setCrash({ hit, at: time })
          if (hit) play('runner.crash')
          play(hit ? 'game.over' : 'game.win', { after: hit ? 600 : 0 })
          sender.sendAfter({ presses: [...presses] }, END_PAUSE_MS)
        }
      }
      f.part = over ? 1 : Math.max(0, Math.min(1, due - f.runner.tick))
      live.current = f
      setFrame(f)
      setNow(time)
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (!KEYS.has(event.key)) return
      event.preventDefault()
      if (event.repeat) return
      finger.current = { down: true, tapped: true }
    }
    const release = (event: KeyboardEvent) => {
      if (KEYS.has(event.key)) finger.current.down = false
    }
    window.addEventListener('keydown', press)
    window.addEventListener('keyup', release)
    return () => {
      window.removeEventListener('keydown', press)
      window.removeEventListener('keyup', release)
    }
  }, [])

  const touch = (event: PointerEvent<HTMLDivElement>) => {
    // Così si sente quando il dito si alza anche fuori dallo schermo di gioco.
    if (event.isPrimary && event.currentTarget.hasPointerCapture && !event.currentTarget.hasPointerCapture(event.pointerId))
      try {
        event.currentTarget.setPointerCapture(event.pointerId)
      } catch {
        // Un dito già sparito: non importa.
      }
    finger.current = { down: true, tapped: !finger.current.down || finger.current.tapped }
  }
  const lift = () => {
    finger.current.down = false
  }

  const runner = between(frame.before, frame.runner, frame.part)
  const sinceCrash = crash && now - crash.at
  const metres = Math.max(0, Math.floor(frame.runner.x))
  return (
    <div className={css.play} onPointerDown={touch} onPointerUp={lift} onPointerCancel={lift} onLostPointerCapture={lift}>
      <Course
        data={data}
        racer={{ runner, color, shape: me.avatar.shape, crashed: crash?.hit ? sinceCrash : null, hit: crash?.hit }}
        time={now}
        label={`La corsa: ${metresText(metres)}`}
      />
      <div className={css.top}>
        <p className={css.sign}>
          <b className={css.count}>{metres}</b> {metres === 1 ? 'metro' : 'metri'}
        </p>
        {crash && <p className={css.crash}>{crash.hit ? 'Sbam!' : 'Traguardo!'}</p>}
        <FormError message={error} />
      </div>
      <div className={frame.jumps < 2 && runner.x < 22 && !crash ? css.hint : `${css.hint} ${css.gone}`} aria-hidden="true">
        <span>
          <Hand size={30} strokeWidth={2.4} />
          Tocca per saltare
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Le corse già fatte

const filmOf = (data: RunnerData, move: RunnerMove) => race(data, move)
type Film = ReturnType<typeof filmOf>

type StillProps = { data: RunnerData; film: Film; tick: number; label: string; color: string; shape: Racer['shape'] }
/** La corsa a un certo scatto; dopo l'ultimo resta ferma dove ha sbattuto. */
function Still({ data, film, tick, label, color, shape }: StillProps) {
  const end = film.trace.length - 1
  const runner = film.trace[Math.max(0, Math.min(end, Math.floor(tick)))]!
  return (
    <Course
      data={data}
      span={8}
      behind={2.4}
      soil={0.24}
      time={tick * TICK_MS}
      racer={{ runner, color, shape, crashed: film.hit && tick >= end ? (tick - end) * TICK_MS : null, hit: film.hit }}
      label={label}
    />
  )
}

function Reveal({ done, color }: RoundRevealProps<RunnerData, RunnerMove>) {
  const me = useCurrentUser()
  const film = useMemo(() => filmOf(done.view, done.move ?? NO_MOVE), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Still data={done.view} film={film} tick={film.trace.length} color={color} shape={me.avatar.shape} label="Dove ti sei fermato" />
      </div>
      <p className={card.title}>{film.hit ? 'Sbam!' : 'Traguardo!'}</p>
      <p>
        <span className={card.big}>{metresText(metresOf(done.view, done.move))}</span>{' '}
        <span className={card.soft}>{hitText(film.hit)}</span>
      </p>
    </div>
  )
}

const runnerRounds: RoundGame<RunnerData, RunnerMove> = {
  bare: true,
  stepLabel: () => 'Corsa',
  stepDetail: ({ view, move }) => metresText(metresOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(runnerRounds)

const Practice = makePractice<RunnerData, RunnerData, RunnerMove>(runnerRounds, {
  generate: () => generateRunnerData(),
  view: (data) => data,
  limitsMs: () => [RUNNER_LIMIT_MS],
  outcome: ([done]) => metresText(done ? metresOf(done.view, done.move) : 0),
  retryLabel: 'Riprova su un’altra corsa',
})

// ---------------------------------------------------------------- Lo schemino

const ground = (more: Partial<RunnerData>): RunnerData => ({ pits: [], ledges: [], things: [], pace: PACE, ...more })
const GUIDE: { text: string; data: RunnerData; runner: Partial<Runner>; finger?: boolean }[] = [
  {
    text: 'Tocca e salta',
    data: ground({ things: [{ kind: 'riccio', x: 31.1, y: 0 }] }),
    runner: { x: 30.9, y: 1.1, on: null },
    finger: true,
  },
  {
    text: 'Sali sulle assi',
    data: ground({ pits: [[28.2, 33.5]], ledges: [{ kind: 'piattaforma', from: 29.2, to: 32.4, y: 1.2 }] }),
    runner: { x: 30.6, y: 1.2, on: 0 },
  },
  {
    text: 'Sotto si passa',
    data: ground({ things: [{ kind: 'uccello', x: 30.9, y: 1.22 }] }),
    runner: { x: 30.6, y: 0, on: -1 },
  },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, data, runner, finger }) => (
          <li key={text}>
            <div className={css.guide}>
              <Course
                data={data}
                span={4}
                behind={1.6}
                soil={0.28}
                time={420}
                racer={{ runner: { ...START, ...runner }, color: '#ff8270', shape, crashed: null }}
                label={text}
              />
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

type Entry = ChallengeEntryDto<RunnerMove>
/** Quanto dura il filmato della fine, in scatti. */
const CLIP_TICKS = 300

function Comparison({ results }: { results: VisibleResults<RunnerData, RunnerMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const films = useMemo(
    () => new Map(entries.flatMap((e): [string, Film][] => (e.move ? [[e.player.id, filmOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sull'urto.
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
            const end = film.trace.length - 1
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <Still
                    data={data}
                    film={film}
                    tick={played === null ? end + 60 : Math.max(0, end - CLIP_TICKS) + played / TICK_MS}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    label={`La fine della corsa di ${nameOf(entry)}`}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{hitText(film.hit)}</span>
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
        detail={(entry: Entry) => hitText(films.get(entry.player.id)?.hit ?? null)}
      />
    </>
  )
}

export const runnerClient: ClientGame<RunnerData, RunnerMove, RunnerData, RunnerMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: metresText,
  moveName: { one: 'corsa', many: 'corse' },
  tiebreakNote: 'A parità di metri vince chi è arrivato qualche centimetro più in là.',
}
