import { Hand } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  CANOE_LIMIT_MS,
  countCanoe,
  descend,
  generateCanoeData,
  hitOf,
  LENGTH,
  MAX_STROKES,
  MIN_GAP,
  START,
  TICK_MS,
  type Canoe,
  type CanoeData,
  type CanoeMove,
  type Hit,
  type Side,
} from '../../../../shared/canoe.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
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
import css from './canoeClient.module.css'
import { bladeAt, River, type Paddler, type Ring } from './River.tsx'

/** Dopo l'urto si resta un attimo a guardare. */
const END_PAUSE_MS = 1_300
const NO_MOVE: CanoeMove = { strokes: [] }

const metresText = (n: number) => `${n} ${n === 1 ? 'metro' : 'metri'}`
const metresOf = (data: CanoeData, move: CanoeMove | null) => countCanoe(data, move ?? NO_MOVE)?.score ?? 0
const HIT_TEXT: Record<Hit, string> = {
  sponda: 'contro la sponda',
  sasso: 'contro un sasso',
  tronco: 'contro un tronco',
  papera: 'contro una papera',
}
const hitText = (hit: Hit | null) => (hit ? HIT_TEXT[hit] : 'fino in fondo al fiume')

const KEYS: Record<string, Side> = { ArrowLeft: -1, a: -1, ArrowRight: 1, d: 1 }

type Frame = {
  canoe: Canoe
  before: Canoe
  /** Quanto del prossimo scatto è già passato. */
  part: number
  stroke: { side: Side; tick: number } | null
  rings: { x: number; y: number; tick: number }[]
  count: number
}

/** Fra uno scatto e l'altro la canoa si disegna a metà strada: sugli schermi più veloci non va a singhiozzo. */
const between = (a: Canoe, b: Canoe, t: number): Canoe => ({
  ...b,
  tick: a.tick + (b.tick - a.tick) * t,
  x: a.x + (b.x - a.x) * t,
  y: a.y + (b.y - a.y) * t,
  angle: a.angle + (b.angle - a.angle) * t,
})

/** Ogni tocco è una pagaiata: a sinistra dello schermo si gira a sinistra, a destra a destra. */
function Play({ current, error, color, onMove }: RoundPlayProps<CanoeData, CanoeMove>) {
  const data = current.view
  const me = useCurrentUser()
  const startedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<CanoeMove>(onMove, current.endsAt, error)
  const [frame, setFrame] = useState<Frame>({ canoe: START, before: START, part: 1, stroke: null, rings: [], count: 0 })
  const live = useRef(frame)
  const strokes = useRef<number[]>([])
  /** Il tocco che aspetta il prossimo scatto. */
  const asked = useRef<Side | null>(null)
  const [crash, setCrash] = useState<{ hit: Hit | null; at: number } | null>(null)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let over = false
    let id = requestAnimationFrame(function tick() {
      const time = Date.now()
      const f = { ...live.current }
      const due = (time - startedAt) / TICK_MS
      while (!over && f.canoe.tick + 1 <= due) {
        const { canoe } = f
        const since = canoe.tick - (f.stroke?.tick ?? 0)
        let side: Side | 0 = 0
        if (asked.current && since >= (f.stroke ? MIN_GAP : 1) && strokes.current.length < MAX_STROKES) {
          side = asked.current
          asked.current = null
          strokes.current = [...strokes.current, side * since]
          sender.latest.current = { strokes: strokes.current }
          const [x, y] = bladeAt(canoe, side)
          f.stroke = { side, tick: canoe.tick }
          f.rings = [...f.rings.slice(-5), { x, y, tick: canoe.tick }]
          f.count++
          play('canoe.stroke', { n: f.count, pan: side * 0.5 })
        }
        f.before = canoe
        f.canoe = advance(data, canoe, side)
        const hit = hitOf(data, f.canoe)
        const hundreds = Math.floor(f.canoe.y / 100)
        if (hundreds > Math.floor(canoe.y / 100)) play('game.mark', { n: hundreds - 1 })
        if (hit || f.canoe.y >= LENGTH) {
          over = true
          setCrash({ hit, at: time })
          if (hit) play('canoe.crash')
          play(hit ? 'game.over' : 'game.win', { after: hit ? 600 : 0 })
          sender.sendAfter({ strokes: strokes.current }, END_PAUSE_MS)
        }
      }
      f.part = over ? 1 : Math.max(0, Math.min(1, due - f.canoe.tick))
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
      if (!side || event.repeat) return
      event.preventDefault()
      asked.current = side
    }
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])

  const tap = (event: PointerEvent<HTMLDivElement>) => {
    const { left, width } = event.currentTarget.getBoundingClientRect()
    asked.current = event.clientX < left + width / 2 ? -1 : 1
  }

  const canoe = between(frame.before, frame.canoe, frame.part)
  const sinceCrash = crash && now - crash.at
  // Da quanto è successo qualcosa: si conta anche dopo l'urto, quando la canoa è ferma.
  const ago = (tick: number) => (frame.canoe.tick - tick) * TICK_MS + (sinceCrash ?? 0)
  const metres = Math.max(0, Math.floor(frame.canoe.y))
  return (
    <div className={css.play} onPointerDown={tap}>
      <River
        data={data}
        paddler={{
          canoe,
          color,
          shape: me.avatar.shape,
          stroke: frame.stroke && { side: frame.stroke.side, ms: ago(frame.stroke.tick) },
          crashed: crash?.hit ? sinceCrash : null,
        }}
        rings={frame.rings.map(({ x, y, tick }): Ring => ({ x, y, ms: ago(tick) }))}
        label={`Il fiume: ${metresText(metres)}`}
      />
      <div className={css.top}>
        <p className={css.sign}>
          <b className={css.count}>{metres}</b> {metres === 1 ? 'metro' : 'metri'}
        </p>
        {crash && <p className={css.crash}>{crash.hit ? 'Sbam!' : 'In fondo al fiume!'}</p>}
        <FormError message={error} />
      </div>
      <div className={frame.count < 2 && canoe.y < 30 && !crash ? css.hints : `${css.hints} ${css.gone}`} aria-hidden="true">
        <span>
          <Hand size={30} strokeWidth={2.4} />
          Tocca
        </span>
        <span>
          <Hand size={30} strokeWidth={2.4} />
          Tocca
        </span>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Le discese già fatte

/** Una discesa rifatta, con il momento di ogni pagaiata. */
function filmOf(data: CanoeData, move: CanoeMove) {
  let tick = 0
  const strokes = move.strokes.map((gap) => {
    tick += Math.abs(gap)
    return { side: (gap > 0 ? 1 : -1) as Side, tick }
  })
  return { ...descend(data, move), strokes }
}
type Film = ReturnType<typeof filmOf>

type StillProps = { data: CanoeData; film: Film; tick: number; label: string } & Pick<Paddler, 'color' | 'shape'>
/** La discesa a un certo scatto; dopo l'ultimo resta ferma dove ha sbattuto. */
function Still({ data, film, tick, label, color, shape }: StillProps) {
  const end = film.trace.length - 1
  const canoe = film.trace[Math.max(0, Math.min(end, Math.floor(tick)))]!
  const done = film.strokes.filter((s) => s.tick <= tick && s.tick <= end)
  const last = done.at(-1)
  const ago = (from: number) => (tick - from) * TICK_MS
  return (
    <River
      data={data}
      near={[84, 104]}
      paddler={{
        canoe,
        color,
        shape,
        stroke: last ? { side: last.side, ms: ago(last.tick) } : null,
        crashed: film.hit && tick > end ? ago(end) : null,
      }}
      rings={done.slice(-5).map((s) => {
        const [x, y] = bladeAt(film.trace[s.tick]!, s.side)
        return { x, y, ms: ago(s.tick) }
      })}
      label={label}
    />
  )
}

function Reveal({ done, color }: RoundRevealProps<CanoeData, CanoeMove>) {
  const me = useCurrentUser()
  const film = useMemo(() => filmOf(done.view, done.move ?? NO_MOVE), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Still
          data={done.view}
          film={film}
          tick={film.trace.length - 1}
          color={color}
          shape={me.avatar.shape}
          label="Dove ti sei fermato"
        />
      </div>
      <p className={card.title}>{film.hit ? 'Sbam!' : 'In fondo al fiume!'}</p>
      <p>
        <span className={card.big}>{metresText(metresOf(done.view, done.move))}</span>{' '}
        <span className={card.soft}>{hitText(film.hit)}</span>
      </p>
    </div>
  )
}

const canoeRounds: RoundGame<CanoeData, CanoeMove> = {
  bare: true,
  stepLabel: () => 'Discesa',
  stepDetail: ({ view, move }) => metresText(metresOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(canoeRounds)

const Practice = makePractice<CanoeData, CanoeData, CanoeMove>(canoeRounds, {
  generate: () => generateCanoeData(),
  view: (data) => data,
  limitsMs: () => [CANOE_LIMIT_MS],
  outcome: ([done]) => metresText(done ? metresOf(done.view, done.move) : 0),
  retryLabel: 'Riprova su un altro fiume',
})

// ---------------------------------------------------------------- Lo schemino

const guideRiver = (obstacles: CanoeData['obstacles']): CanoeData => ({
  river: Array.from({ length: 24 }, (): [number, number] => [0, 3]),
  obstacles,
})
const GUIDE: { text: string; data: CanoeData; canoe: Partial<Canoe>; side: Side; hit?: boolean }[] = [
  { text: 'Tocca e gira di lì', data: guideRiver([]), canoe: { x: 0.2, angle: -0.5 }, side: -1 },
  {
    text: 'Evita tutto',
    data: guideRiver([
      { kind: 'sasso', x: 0.9, y: 33.4, half: 0.8 },
      { kind: 'papera', x: -1.9, y: 35.4, half: 0.42 },
    ]),
    canoe: { x: -0.9, angle: -0.12 },
    side: -1,
  },
  {
    text: 'Se sbatti, finisce',
    data: guideRiver([{ kind: 'tronco', x: 1.6, y: 31.6, half: 1.9 }]),
    canoe: { x: 0.2, angle: 0.15 },
    side: 1,
    hit: true,
  },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, data, canoe, side, hit }, i) => (
          <li key={text}>
            <div className={css.guide}>
              <River
                data={data}
                near={[64, 64]}
                paddler={{
                  canoe: { ...START, y: 30, ...canoe },
                  color: '#ff8270',
                  shape,
                  stroke: { side, ms: 120 },
                  crashed: hit ? 160 : null,
                }}
                label={text}
              />
              {i === 0 && <Hand className={css.finger} size={26} strokeWidth={2.4} aria-hidden="true" />}
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<CanoeMove>
/** Quanto dura il filmato della fine, in scatti. */
const CLIP_TICKS = 300

function Comparison({ results }: { results: VisibleResults<CanoeData, CanoeMove> }) {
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
                    tick={played === null ? end : Math.max(0, end - CLIP_TICKS) + played / TICK_MS}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    label={`La fine della discesa di ${nameOf(entry)}`}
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

export const canoeClient: ClientGame<CanoeData, CanoeMove, CanoeData, CanoeMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: metresText,
  moveName: { one: 'discesa', many: 'discese' },
  tiebreakNote: 'A parità di metri vince chi è arrivato qualche centimetro più in là.',
}
