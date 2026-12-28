import { Coins, Hand } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  begin,
  countGravity,
  factorAt,
  generateGravityData,
  GRAVITY_LIMIT_MS,
  HIGH,
  MAX_TAPS,
  pointsOf,
  race,
  step,
  TICK_MS,
  type GravityData,
  type GravityMove,
  type Hit,
  type World,
} from '../../../../shared/gravity.ts'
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
import css from './gravityClient.module.css'
import { House, type Draw } from './House.tsx'
import type { Picture, View } from './paint.ts'

/** Dopo l'urto si resta un attimo a guardare. */
const END_PAUSE_MS = 1_300
/** Un vuoto fra due fotogrammi più lungo di così è un inceppo: la corsa aspetta, invece di saltare avanti. */
const HICCUP_MS = 80
const NO_MOVE: GravityMove = { taps: [] }

const pointsText = GAME_WORDS.gravita.score
const scoreOf = (data: GravityData, move: GravityMove | null) => countGravity(data, move ?? NO_MOVE)?.score ?? 0
const metresText = (w: World) => `${Math.floor(w.x).toLocaleString('it-IT')} ${Math.floor(w.x) === 1 ? 'metro' : 'metri'}`
const extrasText = (w: World) => (w.coins ? `${metresText(w)}, ${w.coins} ${w.coins === 1 ? 'gettone' : 'gettoni'}` : metresText(w))
const END_TEXT: Record<Hit, string> = { spine: 'Ahi, le spine!', tappeto: 'Sbam!', arrivo: 'Fino in fondo!' }

const pictureOf = (w: World): Picture => ({
  x: w.x,
  y: w.y,
  down: w.down,
  stands: w.on !== null,
  tick: w.tick,
  taken: w.taken,
  over: w.over,
})
const START = pictureOf(begin())
const KEYS = new Set([' ', 'ArrowUp', 'ArrowDown', 'w', 's'])

// ---------------------------------------------------------------- La corsa

/** L'annuncio nella fascia in basso, dove non copre la corsa: se ne va da solo. */
type Notice = { id: number; text: string }

function Play({ current, error, color, onMove }: RoundPlayProps<GravityData, GravityMove>) {
  const data = current.view
  const me = useCurrentUser()
  const sender = useRoundSender<GravityMove>(onMove, current.endsAt, error)
  const draw = useRef<Draw>(null)
  /** I tocchi che aspettano il prossimo scatto. */
  const waiting = useRef(0)
  const [score, setScore] = useState({ points: 0, metres: 0, coins: 0 })
  const [notice, setNotice] = useState<Notice | null>(null)
  const [flips, setFlips] = useState(0)
  const [end, setEnd] = useState<Hit | null>(null)

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    const w = begin()
    const taps: number[] = []
    const trail: [number, number][] = []
    let last = 0
    let count = 0
    /** I gettoni presi uno dopo l'altro suonano sempre più alti. */
    let row = 0
    let rowAt = 0
    let was = { x: w.x, y: w.y }
    let flip = 1
    let from = Date.now()
    let seen = from
    let sent = false
    const tell = (text: string) => setNotice({ id: ++count, text })
    let id = requestAnimationFrame(function tick() {
      const now = Date.now()
      const gap = now - seen
      if (gap > HICCUP_MS && gap < 1_000) from += gap - HICCUP_MS
      seen = now
      const due = (now - from) / TICK_MS
      while (!w.over && w.tick + 1 <= due) {
        const tap = waiting.current > 0 && taps.length < MAX_TAPS
        if (tap) {
          waiting.current--
          taps.push(w.tick - last)
          last = w.tick
          sender.latest.current = { taps: [...taps] }
          setFlips((n) => n + 1)
        }
        const before = { on: w.on, coins: w.coins, factor: factorAt(data, w.x), light: inBubbles(data, w.x), far: w.x }
        was = { x: w.x, y: w.y }
        step(data, w, tap)
        if (tap) play(w.down === 1 ? 'gravity.down' : 'gravity.up')
        else if (before.on === null && w.on !== null) play('gravity.land')
        if (w.coins > before.coins) {
          row = w.tick - rowAt < 50 ? row + 1 : 0
          rowAt = w.tick
          play('gravity.coin', { n: row })
        }
        const factor = factorAt(data, w.x)
        if (factor !== before.factor) {
          play(factor > before.factor ? 'gravity.fast' : 'gravity.slow')
          if (factor !== 1) tell(factor > 1 ? 'Più veloce!' : 'Più piano…')
        }
        if (inBubbles(data, w.x) && !before.light) {
          play('gravity.bubble')
          tell('Si galleggia!')
        }
        const hundreds = Math.floor(w.x / 100)
        if (hundreds > Math.floor(before.far / 100)) {
          play('game.mark', { n: hundreds - 1 })
          tell(`${hundreds * 100} metri!`)
        }
        if (w.tick % 2 === 0) {
          trail.push([w.x, w.y])
          if (trail.length > 9) trail.shift()
        }
      }
      if (w.over && !sent) {
        sent = true
        setEnd(w.over)
        if (w.over !== 'arrivo') play('gravity.crash')
        play(w.over === 'arrivo' ? 'game.win' : 'game.over', { after: w.over === 'arrivo' ? 0 : 500 })
        sender.sendAfter({ taps: [...taps] }, END_PAUSE_MS)
      }
      // Fra uno scatto e l'altro si disegna a metà strada: sugli schermi più veloci non va a singhiozzo.
      const part = w.over ? 1 : Math.max(0, Math.min(1, due - w.tick))
      flip += Math.max(-0.28, Math.min(0.28, w.down - flip)) * Math.min(2, Math.max(0.3, gap / 16.7))
      flip = Math.max(-1, Math.min(1, flip))
      const picture = { ...pictureOf(w), x: was.x + (w.x - was.x) * part, y: was.y + (w.y - was.y) * part, tick: w.tick - 1 + part }
      draw.current?.(picture, trail, flip)
      const [points, metres, coins] = [pointsOf(w), Math.floor(w.x), w.coins]
      setScore((known) => (known.points === points && known.metres === metres ? known : { points, metres, coins }))
      id = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(id)
  }, [data]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (!KEYS.has(event.key)) return
      event.preventDefault()
      if (!event.repeat) waiting.current = Math.min(2, waiting.current + 1)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])
  /** Due tocchi vicinissimi valgono tutti e due, uno per scatto. */
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    waiting.current = Math.min(2, waiting.current + 1)
  }

  return (
    <div className={css.play} onPointerDown={touch}>
      <div className={css.scene}>
        <House
          data={data}
          picture={START}
          color={color}
          shape={me.avatar.shape}
          draw={draw}
          label={`La casa sottosopra: ${pointsText(score.points)}, ${score.metres} metri`}
        />
      </div>
      {notice && !end && (
        <p key={notice.id} className={css.notice} onAnimationEnd={() => setNotice((now) => (now?.id === notice.id ? null : now))}>
          {notice.text}
        </p>
      )}
      <div className={css.top}>
        <p className={css.sign}>
          <span>
            <b className={css.count}>{score.points}</b> {score.points === 1 ? 'punto' : 'punti'}
          </span>
          <span className={css.coins} aria-label={`${score.coins} gettoni`}>
            <Coins size={19} strokeWidth={2.6} aria-hidden="true" />
            {score.coins}
          </span>
        </p>
        {end && <p className={css.over}>{END_TEXT[end]}</p>}
        <FormError message={error} />
      </div>
      <p className={flips < 3 && !end ? css.hint : `${css.hint} ${css.gone}`} aria-hidden="true">
        <Hand size={24} strokeWidth={2.4} />
        {flips ? 'Tocca anche in volo' : 'Tocca per capovolgerti'}
      </p>
    </div>
  )
}
const inBubbles = ({ bubbles }: GravityData, x: number) => bubbles.some(([a, b]) => x >= a && x < b)

// ---------------------------------------------------------------- Le corse già fatte

/** Il filmato della fine: quanto è lungo, e ogni quanti scatti c'è una figura. */
const [CLIP_TICKS, CLIP_GAP] = [300, 2]
type Clip = { frames: Picture[]; end: World }
function clipOf(data: GravityData, move: GravityMove): Clip {
  const end = race(data, move)!
  const frames: Picture[] = []
  race(data, move, (w) => {
    if (w.over || (w.tick > end.tick - CLIP_TICKS && w.tick % CLIP_GAP === 0)) frames.push({ ...pictureOf(w), taken: [...w.taken] })
  })
  return { frames, end }
}
/** Nei riquadri piccoli si vede tutto il corridoio. */
const SMALL: View = { tall: HIGH + 1.7, middle: HIGH / 2, behind: 5 }

function Reveal({ done, color }: RoundRevealProps<GravityData, GravityMove>) {
  const me = useCurrentUser()
  const { frames, end } = useMemo(() => clipOf(done.view, done.move ?? NO_MOVE), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <House
          data={done.view}
          picture={frames.at(-1)!}
          color={color}
          shape={me.avatar.shape}
          view={{ ...SMALL, behind: 7 }}
          label="Dove è finita la corsa"
        />
      </div>
      <p className={card.title}>{END_TEXT[end.over!]}</p>
      <p>
        <span className={card.big}>{pointsText(pointsOf(end))}</span> <span className={card.soft}>{extrasText(end)}</span>
      </p>
    </div>
  )
}

const gravityRounds: RoundGame<GravityData, GravityMove> = {
  bare: true,
  stepLabel: () => 'Corsa',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}
const Timed = makeTimed(gravityRounds)
const Practice = makePractice<GravityData, GravityData, GravityMove>(gravityRounds, {
  generate: () => generateGravityData(),
  view: (data) => data,
  limitsMs: () => [GRAVITY_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova in un’altra casa',
})

// ---------------------------------------------------------------- Lo schemino

const empty: GravityData = { spikes: [], carpets: [], portals: [], bubbles: [], coins: [] }
const still = { down: 1, stands: true, tick: 0, taken: [], over: null } as const
const GUIDE: { text: string; data: GravityData; picture: Picture; view: View; finger?: boolean }[] = [
  {
    text: 'Tocca',
    data: { ...empty, spikes: [[31, 33.4, 0, 0.95]] },
    picture: { ...still, x: 31.6, y: HIGH - 0.9, down: -1 },
    view: { tall: HIGH + 1.4, middle: HIGH / 2, behind: 4.6 },
    finger: true,
  },
  {
    text: 'Anche in volo',
    data: {
      ...empty,
      spikes: [
        [31.4, 32.5, 0, 3.4],
        [31.4, 32.5, 1, 3.6],
      ],
      coins: [
        [32, 6],
        [34, 6],
      ],
    },
    picture: { ...still, x: 30, y: 5.6, stands: false },
    view: { tall: HIGH + 1.4, middle: HIGH / 2, behind: 4.6 },
  },
  {
    text: 'Usa i tappeti',
    data: {
      ...empty,
      spikes: [
        [26, 40, 0, 0.95],
        [26, 40, 1, 0.95],
      ],
      carpets: [[28, 33, 5.4, 0, 120, 0]],
    },
    picture: { ...still, x: 30.4, y: 6.5 },
    view: { tall: HIGH + 1.4, middle: HIGH / 2, behind: 5.6 },
  },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, data, picture, view, finger }) => (
          <li key={text}>
            <div className={css.guide}>
              <House data={data} picture={picture} color="#ff8270" shape={shape} label={text} view={view} big={2} />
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

type Entry = ChallengeEntryDto<GravityMove>

function Comparison({ results }: { results: VisibleResults<GravityData, GravityMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const clips = useMemo(
    () => new Map(entries.flatMap((e): [string, Clip][] => (e.move ? [[e.player.id, clipOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sull'urto.
  const [played, setPlayed] = useState<number | null>(null)
  const playing = played !== null
  const length = Math.max(1, ...shown.map((e) => clips.get(e.player.id)!.frames.length)) * CLIP_GAP * TICK_MS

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
            const { frames, end } = clips.get(entry.player.id)!
            const at = played === null ? frames.length - 1 : Math.min(frames.length - 1, Math.floor(played / TICK_MS / CLIP_GAP))
            return (
              <figure key={entry.player.id}>
                <div className={css.small}>
                  <House
                    data={data}
                    picture={frames[at]!}
                    color={colorOf(entry)}
                    shape={entry.player.avatar.shape}
                    view={SMALL}
                    label={`La fine della corsa di ${nameOf(entry)}`}
                  />
                </div>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{metresText(end)}</span>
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
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => {
          const clip = clips.get(entry.player.id)
          return clip ? extrasText(clip.end) : ''
        }}
      />
    </>
  )
}

export const gravityClient: ClientGame<GravityData, GravityMove, GravityData, GravityMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di punti vince chi è arrivato qualche centimetro più in là.',
}
