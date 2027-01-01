import { Clock, Hand } from 'lucide-react'
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import type { AvatarShape } from '../../../../shared/avatar.ts'
import {
  begin,
  BODY,
  countSwing,
  FLIGHT_SECONDS,
  generateSwingData,
  MAX_TURNS,
  pointsOf,
  step,
  TICKS_PER_SECOND,
  SWING_LIMIT_MS,
  TICK_MS,
  type Flight,
  type Happening,
  type SwingData,
  type SwingMove,
} from '../../../../shared/swing.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { steadyClock } from '../../../lib/steadyClock.ts'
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
import { CLIP_GAP, clipOf, type Clip } from './clip.ts'
import { leanOf, LOOK_LONG } from './look.ts'
import { Side, type Picture } from './Side.tsx'
import css from './swingClient.module.css'
import type { Film, Finder } from './TentScene.tsx'

const loadScene = () => import('./TentScene.tsx')
const TentScene = lazy(loadScene)

/** Dopo la caduta si resta un attimo a guardare. */
const END_PAUSE_MS = 1_300
/** Un vuoto fra due fotogrammi più lungo di così è un inceppo. */
const HICCUP_MS = 80
const NO_MOVE: SwingMove = { turns: [] }

const pointsText = GAME_WORDS.volo.score
const scoreOf = (data: SwingData, move: SwingMove | null) => countSwing(data, move ?? NO_MOVE)?.score ?? 0
const metresOf = (f: Flight) => Math.floor(Math.max(0, f.far))
const metresText = (n: number) => `${n.toLocaleString('it-IT')} ${n === 1 ? 'metro' : 'metri'}`
const hoopsText = (n: number) => `${n} ${n === 1 ? 'cerchio' : 'cerchi'}`
const flipsText = (n: number) => `${n} ${n === 1 ? 'capriola' : 'capriole'}`
/** Quanti secondi restano, arrotondati in su: a zero è finita davvero. */
const leftOf = (f: Flight) => FLIGHT_SECONDS - Math.floor(f.tick / TICKS_PER_SECOND)
/** Negli ultimi secondi l'orologio si fa rosso, e verso la fine si sente. */
const [HURRY, BEATS] = [10, 5]
/** Ogni quanto di uno scatto la telecamera si avvicina a dove vuole guardare, e quanto piano cambia idea sulla velocità. */
const [FOLLOW, GLANCE] = [0.11, 0.045]
const fell = (f: Flight) => f.over && f.y <= BODY
const FLIPS = ['', 'Capriola!', 'Doppia!', 'Tripla!']

// ---------------------------------------------------------------- Il volo

/** Una scritta che spunta accanto a chi vola e se ne va. */
type Pop = { id: number; text: string; kind: 'punti' | 'giro' | 'male'; left: number; top: number }

function sounds(news: Happening, f: Flight, data: SwingData) {
  if (news.what === 'presa') {
    play(data.hooks[news.hook]![0] === 'elastico' ? 'swing.spring' : 'swing.grab')
    if (news.flips) play('swing.flip', { n: news.flips, after: 70 })
  } else if (news.what === 'lascia') play('swing.leap', { n: Math.max(0, f.vy) })
  else if (news.what === 'scoppia') play('swing.burst')
  else if (news.what === 'cerchio') play('swing.hoop', { n: news.row })
  else if (news.what === 'rimbalzo') {
    play('swing.bounce')
    if (news.flips) play('swing.flip', { n: news.flips, after: 70 })
  } else if (news.what === 'terra') play('swing.fall')
  else if (news.flips) play('swing.flip', { n: news.flips })
}

function Play({ current, error, color, onMove }: RoundPlayProps<SwingData, SwingMove>) {
  const data = current.view
  const me = useCurrentUser()
  const sender = useRoundSender<SwingMove>(onMove, current.endsAt, error)
  /** Quello che la scena legge a ogni fotogramma: così si muove tutto senza ridisegnare la pagina. */
  const film = useRef<Film>(null!)
  if (!film.current) {
    const flight = begin()
    film.current = {
      flight,
      was: { x: flight.x, y: flight.y },
      part: 1,
      lean: 0,
      leant: 0,
      lit: new Map(),
      eye: { was: 0, now: 0, lead: 0 },
      ahead: 2.5,
      advance: null,
    }
  }
  const finder = useRef<Finder | null>(null)
  /** Il dito che tiene; tapped: ha toccato e lasciato fra uno scatto e l'altro, ma conta lo stesso. */
  const finger = useRef<{ id: number | 'tasto' } | null>(null)
  const tapped = useRef(false)
  const [score, setScore] = useState({ points: 0, metres: 0, left: FLIGHT_SECONDS })
  const [pops, setPops] = useState<Pop[]>([])
  const [grabs, setGrabs] = useState(0)
  /** Com'è finita, quando è finita. */
  const [end, setEnd] = useState<'terra' | 'tempo' | null>(null)
  const [ready, setReady] = useState(false)
  const onReady = useCallback(() => setReady(true), [])

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    if (!ready) return
    const scene = film.current
    const f = scene.flight
    const turns: number[] = []
    let last = 0
    let held = false
    let over = false
    let count = 0
    /** Il tempo comincia quando si stacca dalla pedana. */
    let from: number | null = null
    let seen = performance.now()
    const steady = steadyClock()
    const pop = (text: string, kind: Pop['kind'], lift = 1.3) => {
      const [left, top] = finder.current?.(f.x, f.y + lift) ?? [0.5, 0.5]
      const it = { id: ++count, text, kind, left: Math.max(0.2, Math.min(0.8, left)), top: Math.max(0.16, Math.min(0.9, top)) }
      setPops((all) => [...all.slice(-3), it])
    }
    const tell = (news: Happening) => {
      sounds(news, f, data)
      if (news.what === 'presa') setGrabs((n) => n + 1)
      if (news.what === 'cerchio') {
        scene.lit.set(news.hoop, performance.now())
        pop(news.row > 1 ? `+${news.points} (${news.row} di fila)` : `+${news.points}`, 'punti')
      } else if ((news.what === 'presa' || news.what === 'rimbalzo' || news.what === 'tempo') && news.flips)
        pop(`${FLIPS[Math.min(3, news.flips)]} +${news.points}`, 'giro')
      else if (news.what === 'scoppia') pop('Pum!', 'male', 5)
    }
    scene.advance = (stamp) => {
      const now = steady(stamp)
      // Se il telefono si inceppa un attimo il volo aspetta, invece di saltare avanti.
      if (from !== null && now - seen > HICCUP_MS && now - seen < 1_000) from += now - seen - HICCUP_MS
      seen = now
      if (from === null && (finger.current || tapped.current)) {
        from = now - TICK_MS
        scene.eye.was = scene.eye.now = f.x + scene.ahead
      }
      const due = from === null ? 0 : (now - from) / TICK_MS
      while (!over && from !== null && f.tick + 1 <= due) {
        const want = !!finger.current || tapped.current
        tapped.current = false
        // Due cambi nello stesso scatto non ci sono mai: qui se ne guarda uno per scatto.
        if (want !== held && turns.length < MAX_TURNS) {
          held = want
          turns.push(f.tick - last)
          last = f.tick
          sender.latest.current = { turns: [...turns] }
        }
        const { spin, far } = f
        const left = leftOf(f)
        scene.was = { x: f.x, y: f.y }
        scene.leant = scene.lean
        step(data, f, held)
        scene.lean = leanOf(data, f, spin, scene.lean)
        // Andando forte si guarda un po' più avanti. Ci si arriva piano: a ogni presa la velocità cambia di colpo.
        const { eye } = scene
        eye.was = eye.now
        eye.lead += (Math.max(-2, Math.min(9, f.vx)) * 0.12 - eye.lead) * GLANCE
        eye.now += (f.x + scene.ahead + eye.lead - eye.now) * FOLLOW
        for (const news of f.news) tell(news)
        const marks = Math.floor(f.far / LOOK_LONG)
        if (marks > Math.floor(far / LOOK_LONG)) {
          play('game.mark', { n: marks - 1 })
          pop(`${marks * LOOK_LONG} metri!`, 'giro', 3)
        }
        if (leftOf(f) < left && leftOf(f) > 0 && leftOf(f) <= BEATS) play('game.tick')
        if (f.over) {
          over = true
          if (fell(f)) scene.lean = scene.leant = 0
          setEnd(fell(f) ? 'terra' : 'tempo')
          play(fell(f) ? 'game.over' : 'game.win', { after: fell(f) ? 500 : 200 })
          sender.sendAfter({ turns: [...turns] }, END_PAUSE_MS)
        }
      }
      scene.part = over || from === null ? 1 : Math.max(0, Math.min(1, due - f.tick))
      const [points, metres, left] = [pointsOf(f), metresOf(f), leftOf(f)]
      setScore((known) => (known.points === points && known.metres === metres && known.left === left ? known : { points, metres, left }))
    }
    return () => {
      scene.advance = null
    }
  }, [data, ready]) // eslint-disable-line react-hooks/exhaustive-deps

  const press = (id: number | 'tasto') => {
    finger.current = { id }
    tapped.current = true
  }
  const lift = (id: number | 'tasto') => {
    if (finger.current?.id === id) finger.current = null
  }
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key !== ' ' && event.key !== 'ArrowUp') return
      event.preventDefault()
      if (event.type === 'keyup') lift('tasto')
      else if (!event.repeat) press('tasto')
    }
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', key)
    return () => {
      window.removeEventListener('keydown', key)
      window.removeEventListener('keyup', key)
    }
  }, [])
  const touch = (event: PointerEvent<HTMLDivElement>) => {
    // Così il dito si segue anche se esce dallo schermo di gioco.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Un dito già sparito: non importa.
    }
    press(event.pointerId)
  }
  const untouch = (event: PointerEvent<HTMLDivElement>) => lift(event.pointerId)

  const hint = grabs === 0 ? 'Tieni premuto per partire' : grabs === 1 ? 'Lascia per volare' : 'Tieni premuto per agganciarti'
  return (
    <div className={css.play} onPointerDown={touch} onPointerUp={untouch} onPointerCancel={untouch} onLostPointerCapture={untouch}>
      <div className={css.scene} role="img" aria-label={`Il tendone: ${pointsText(score.points)}, ${metresText(score.metres)}`}>
        <Suspense fallback={null}>
          <TentScene data={data} film={film} finder={finder} onReady={onReady} color={color} shape={me.avatar.shape} />
        </Suspense>
      </div>
      {pops.map(({ id, text, kind, left, top }) => (
        <p
          key={id}
          className={`${css.pop} ${kind === 'punti' ? '' : kind === 'giro' ? css.trick : css.ouch}`}
          style={{ left: `${left * 100}%`, top: `${top * 100}%` }}
          onAnimationEnd={() => setPops((all) => all.filter((p) => p.id !== id))}
        >
          {text}
        </p>
      ))}
      <div className={css.top}>
        <p className={css.sign}>
          <span className={score.left <= HURRY ? `${css.clock} ${css.hurry}` : css.clock} aria-label={`${score.left} secondi`}>
            <Clock size={20} strokeWidth={2.75} aria-hidden="true" />
            {score.left}
          </span>
          <span>
            <b className={css.count}>{score.points}</b> {score.points === 1 ? 'punto' : 'punti'}
          </span>
          <span className={css.metres}>{score.metres} m</span>
        </p>
        {end && <p className={css.crash}>{end === 'terra' ? 'A terra!' : 'Tempo!'}</p>}
        <FormError message={error} />
      </div>
      <p className={grabs < 3 && !end ? css.hint : `${css.hint} ${css.gone}`} aria-hidden="true">
        <Hand size={24} strokeWidth={2.4} />
        {hint}
      </p>
    </div>
  )
}

// ---------------------------------------------------------------- I voli già fatti

const extrasText = (f: Flight) =>
  [metresText(metresOf(f)), f.hoops && hoopsText(f.hoops), f.flips && flipsText(f.flips)].filter(Boolean).join(', ')

function Reveal({ done, color }: RoundRevealProps<SwingData, SwingMove>) {
  const me = useCurrentUser()
  const { frames, end } = useMemo(() => clipOf(done.view, done.move ?? NO_MOVE), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <div className={css.small}>
        <Side
          data={done.view}
          picture={frames.at(-1)!}
          color={color}
          shape={me.avatar.shape}
          label="Dove è finito il volo"
          wide={17}
          lead={0.5}
        />
      </div>
      <p className={card.title}>{fell(end) ? 'A terra!' : done.move?.turns.length ? 'Tempo scaduto!' : 'Non sei partito'}</p>
      <p>
        <span className={card.big}>{pointsText(pointsOf(end))}</span> <span className={card.soft}>{extrasText(end)}</span>
      </p>
    </div>
  )
}

const swingRounds: RoundGame<SwingData, SwingMove> = {
  bare: true,
  stepLabel: () => 'Volo',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(swingRounds)

const Practice = makePractice<SwingData, SwingData, SwingMove>(swingRounds, {
  generate: () => generateSwingData(),
  view: (data) => data,
  limitsMs: () => [SWING_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova in un altro tendone',
})

// ---------------------------------------------------------------- Lo schemino

const LESSON: SwingData = {
  hooks: [
    ['fisso', 24, 8],
    ['fisso', 29.4, 8.2],
  ],
  hoops: [],
  pads: [],
}
const still = { tick: 0, popped: [], down: false }
const GUIDE: { text: string; data: SwingData; picture: Picture; finger?: boolean }[] = [
  { text: 'Tieni: dondoli', data: LESSON, picture: { ...still, x: 25.4, y: 4.6, lean: 0.39, hook: 0 }, finger: true },
  { text: 'Lascia: voli', data: LESSON, picture: { ...still, x: 26.7, y: 5.8, lean: -0.6, hook: null } },
  {
    text: 'Nel cerchio!',
    data: { ...LESSON, hoops: [[26.7, 5.6]] },
    picture: { ...still, x: 26.7, y: 5.6, lean: -0.4, hook: null },
  },
]
function Guide() {
  const shape = useCurrentUser().avatar.shape
  // Mentre si leggono le regole si prepara la scena: quando si comincia è già pronta.
  useEffect(() => void loadScene(), [])
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {GUIDE.map(({ text, data, picture, finger }) => (
          <li key={text}>
            <div className={css.guide}>
              <Side
                data={data}
                picture={picture}
                color="#ff8270"
                shape={shape}
                label={text}
                wide={7.6}
                high={7.4}
                lead={0.47}
                low={2.7}
                big={1.35}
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

type Entry = ChallengeEntryDto<SwingMove>

function Comparison({ results }: { results: VisibleResults<SwingData, SwingMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const clips = useMemo(
    () => new Map(entries.flatMap((e): [string, Clip][] => (e.move ? [[e.player.id, clipOf(data, e.move)]] : []))),
    [entries, data],
  )
  // Quanti ms di filmato sono passati; null: fermo sulla caduta.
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

  const pictureOf = ({ frames }: Clip, shape: AvatarShape, color: string, label: string) => {
    const at = played === null ? frames.length - 1 : Math.min(frames.length - 1, Math.floor(played / TICK_MS / CLIP_GAP))
    return (
      <div className={css.small}>
        <Side data={data} picture={frames[at]!} color={color} shape={shape} label={label} />
      </div>
    )
  }

  return (
    <>
      <section className={card.section} aria-label="Gli ultimi secondi">
        <h3>Gli ultimi secondi</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const clip = clips.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                {pictureOf(clip, entry.player.avatar.shape, colorOf(entry), `La fine del volo di ${nameOf(entry)}`)}
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>{metresText(metresOf(clip.end))}</span>
                </figcaption>
              </figure>
            )
          })}
        </div>
        <Button variant="secondary" onClick={() => setPlayed(0)} disabled={playing}>
          {playing ? 'Guarda…' : 'Rivedi gli ultimi secondi'}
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

export const swingClient: ClientGame<SwingData, SwingMove, SwingData, SwingMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  tiebreakNote: 'A parità di punti si è pari merito.',
}
