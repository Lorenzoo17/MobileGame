import { Hand } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import { onDemand } from '../../../../shared/endless.ts'
import {
  bagCoins,
  blockedOf,
  countCandies,
  generateLevel,
  LEVELS,
  opening,
  placeOf,
  replay,
  SPOTS,
  step,
  tap,
  THIEF_LIMIT_MS,
  TICK_MS,
  type Tap,
  type ThiefData,
  type ThiefMove,
  type World,
} from '../../../../shared/thief.ts'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { AVATAR_FILL } from '../../../styles/theme.ts'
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
import type { Aim, Film } from './FairScene.tsx'
import { NIGHT } from './look.ts'
import { LESSON_VIEW, LESSONS, Plan } from './Plan.tsx'
import css from './thiefClient.module.css'

const loadScene = () => import('./FairScene.tsx')
const FairScene = lazy(loadScene)

/** Quando ti prendono si resta un attimo a guardare. */
const END_PAUSE_MS = 2_200
/** Il livello appena finito resta lì fino a poco prima di quello nuovo. */
const NEW_LEVEL = 16
const NO_MOVE: ThiefMove = { taps: [] }
const ENDINGS = { preso: 'Ti hanno preso!', tempo: 'È già mattina!', finito: 'Fiera ripulita!' }

const coinsText = (n: number) => `${n} ${n === 1 ? 'gettone' : 'gettoni'}`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: ThiefData, move: ThiefMove | null) => countCandies(data, move ?? NO_MOVE)?.score ?? 0

/** Cambia qualcosa che si vede fuori dal movimento: la meta, il sacco, il livello. */
const signOf = ({ level, me, path, bag, over, tick, since }: World) =>
  `${level}|${me.to}|${me.long > 0}|${path.join()}|${bag.join()}|${over?.why ?? ''}|${tick >= since}`

type Note = { key: number; text: string; coins?: number }

/** Si tocca dove andare; guardiani e tempo vanno avanti da soli. */
function Play({ current, error, onMove }: RoundPlayProps<ThiefData, ThiefMove>) {
  const data = current.view
  const startedAt = current.endsAt - current.limitMs
  const { avatar } = useCurrentUser()
  const sender = useRoundSender<ThiefMove>(onMove, current.endsAt, error)
  const [world, setWorld] = useState(() => opening(data))
  const [touched, setTouched] = useState(false)
  const [note, setNote] = useState<Note | null>(null)
  const film = useRef<Film>({ before: world, after: world, part: 1 })
  const aim = useRef<Aim | null>(null)
  const bar = useRef<HTMLSpanElement>(null)
  /** La partita vera, che va avanti anche mentre si guarda ancora il livello appena finito. */
  const game = useRef({ before: world, world, held: null as World | null, taps: [] as Tap[], mark: 0, tick: 0 })

  const show = (next: World) => setWorld((old) => (signOf(old) === signOf(next) ? old : next))
  const hear = (old: World, next: World) => {
    const level = data.levels[old.level]!
    if (next.saved.length > old.saved.length) {
      const last = next.saved.at(-1)!
      play('thief.escape', { n: old.level % 8 })
      const all = last.bag.length === level.candies.length
      return setNote({ key: next.tick, text: all ? 'Tutto il bottino!' : 'In salvo!', coins: last.coins })
    }
    if (next.bag.length > old.bag.length) {
      play('thief.candy', { n: old.bag.length })
      const coins = level.candies[next.bag.at(-1)!]!.coins
      // Al primo livello si dice che adesso si può anche scappare.
      setNote({ key: next.tick, text: old.level === 0 && !old.bag.length ? 'Uscita aperta!' : 'Presa!', coins })
    }
    if (next.over) return
    if (old.me.long && !next.me.long && next.me.from === level.exit && !next.bag.length)
      setNote({ key: next.tick, text: 'Prima una caramella!' })
    if (Math.max(...next.alarm) > 0 && Math.max(...old.alarm) === 0) play('thief.alert')
    if (next.me.from !== old.me.from) play('thief.step', { n: next.tick % 2 })
  }

  /** Porta la partita fino ad adesso. */
  const advance = () => {
    const now = Date.now()
    const due = (now - startedAt) / TICK_MS
    const g = game.current
    while (!g.world.over && g.world.tick + 1 <= due) {
      const old = g.world
      const next = step(data, old)
      hear(old, next)
      if (next.saved.length > old.saved.length && !next.over) g.held = old
      g.before = old
      g.world = next
      if (next.over) {
        play(next.over.why === 'finito' ? 'game.win' : 'thief.caught')
        if (next.over.why !== 'finito') play('game.over', { after: 800 })
        sender.sendAfter({ taps: g.taps }, END_PAUSE_MS)
      }
    }
    if (g.held && g.world.tick >= g.world.since - NEW_LEVEL) {
      g.held = null
      g.before = g.world
      setNote(null)
      play('thief.enter')
    }
    const seen = g.held ?? g.world
    film.current = g.held
      ? { before: seen, after: seen, part: 1 }
      : { before: g.before, after: seen, part: seen.over ? 1 : Math.max(0, Math.min(1, due - seen.tick)) }
    show(seen)
    if (!bar.current || g.held) return
    const left = 1 - Math.max(0, seen.tick - seen.since) / data.levels[seen.level]!.limit
    bar.current.style.transform = `scaleX(${left.toFixed(3)})`
    bar.current.style.background = left > 0.5 ? '#5fd87a' : left > 0.22 ? '#ffd43b' : '#ff4b3a'
    // Verso la fine si sente il tempo che scappa.
    const beat = Math.max(0, 6 - Math.ceil(((seen.since + data.levels[seen.level]!.limit - seen.tick) * TICK_MS) / 1_000))
    if (beat > g.tick) play('game.tick')
    g.tick = beat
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

  const go = (spot: number) => {
    advance()
    const g = game.current
    if (g.held) return
    const next = tap(data, g.world, spot)
    if (!next) return
    g.taps = [...g.taps, [g.world.tick - g.mark, spot]]
    g.mark = g.world.tick
    sender.latest.current = { taps: g.taps }
    // Chi torna sui suoi passi a metà di uno riparte da dove si trova.
    if (next.me.from !== g.world.me.from) g.before = next
    g.world = next
    play('thief.tap')
    setTouched(true)
    show(next)
  }
  const touch = (event: PointerEvent) => {
    const at = aim.current?.(event.clientX, event.clientY)
    if (!at) return
    // La casella libera più vicina al dito: va bene anche toccare una cassa, o appena fuori dalla siepe.
    const blocked = blockedOf(data.levels[game.current.world.level]!)
    let [best, near] = [-1, 1.7 ** 2]
    SPOTS.forEach(({ x, y }, spot) => {
      const far = (x - at[0]) ** 2 + (y - at[1]) ** 2
      if (!blocked[spot] && far < near) [best, near] = [spot, far]
    })
    if (best >= 0) go(best)
  }

  const level = data.levels[world.level]!
  const sack = bagCoins(level, world.bag)
  const rider = { color: AVATAR_FILL[avatar.color], shape: avatar.shape }
  return (
    <div className={css.play} style={{ background: NIGHT }} onPointerDown={touch} onContextMenu={(e) => e.preventDefault()}>
      <Suspense fallback={null}>
        <FairScene level={level} world={world} film={film} aim={aim} rider={rider} />
      </Suspense>
      <div className={css.top}>
        <div className={css.sign}>
          <p>
            <span>
              Livello <b>{world.level + 1}</b>
            </span>
            <span className={sack ? css.sack : undefined}>
              Sacco <b>{sack}</b>
            </span>
            <span>
              In salvo <b>{world.coins}</b>
            </span>
          </p>
          <span className={css.time}>
            <span ref={bar} />
          </span>
        </div>
        <FormError message={error} />
      </div>
      {note && !world.over && (
        <p key={note.key} className={css.note} role="status">
          {note.text} {note.coins && <b>+{note.coins}</b>}
        </p>
      )}
      {world.over ? (
        <p className={css.end}>{ENDINGS[world.over.why]}</p>
      ) : (
        <p className={touched ? `${css.hint} ${css.gone}` : css.hint} aria-hidden="true">
          <Hand size={24} strokeWidth={2.4} /> Tocca dove andare
        </p>
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: ThiefData, move: ThiefMove | null) {
  // La strada fatta nell'ultimo livello, casella per casella.
  let trail: (readonly [number, number])[] = []
  let level = -1
  const end =
    replay(data, move ?? NO_MOVE, (world) => {
      if (world.level !== level) [trail, level] = [[], world.level]
      const { x, y } = SPOTS[world.me.from]!
      const last = trail.at(-1)
      if (!last || last[0] !== x || last[1] !== y) trail = [...trail, [x, y]]
    }) ?? opening(data)
  const me = placeOf(end.me)
  const count = end.saved.length
  return {
    end,
    me,
    trail: [...trail, [me.x, me.y] as const],
    count,
    candies: end.saved.reduce((sum, one) => sum + one.bag.length, 0),
    used: end.saved.reduce((sum, one) => sum + one.ticks, 0) * TICK_MS,
    why: ENDINGS[end.over?.why ?? 'tempo'],
  }
}
type Stats = ReturnType<typeof statsOf>

const Final = ({ data, stats, label, color }: { data: ThiefData; stats: Stats; label: string; color: string }) => (
  <Plan
    level={data.levels[stats.end.level]!}
    label={label}
    bag={stats.end.bag}
    me={stats.me}
    trail={stats.trail}
    color={color}
    ticks={stats.end.tick - stats.end.since}
    caught={stats.end.over?.why === 'preso' ? stats.end.over.guard : null}
  />
)
const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Livelli</dt>
      <dd>{stats.count}</dd>
    </div>
    <div>
      <dt>Caramelle</dt>
      <dd>{stats.candies}</dd>
    </div>
    <div>
      <dt>A livello</dt>
      <dd>{stats.count ? secondsText(stats.used / stats.count) : '–'}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<ThiefData, ThiefMove>) {
  const { avatar } = useCurrentUser()
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  const lost = stats.end.over?.why === 'finito' ? 0 : bagCoins(done.view.levels[stats.end.level]!, stats.end.bag)
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{coinsText(stats.end.coins)}</p>
      <div className={css.summary}>
        <div className={css.small}>
          <Final data={done.view} stats={stats} label="L’ultimo livello, con la tua strada" color={AVATAR_FILL[avatar.color]} />
        </div>
        <div>
          <Numbers stats={stats} />
          {lost > 0 && <p className={card.soft}>Nel sacco perso: {lost}</p>}
        </div>
      </div>
    </div>
  )
}

const thiefRounds: RoundGame<ThiefData, ThiefMove> = {
  bare: true,
  stepLabel: () => 'Fiera',
  stepDetail: ({ view, move }) => coinsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(thiefRounds)

const Practice = makePractice<ThiefData, ThiefData, ThiefMove>(thiefRounds, {
  generate: () => ({ levels: onDemand(LEVELS, (n) => generateLevel(n)) }),
  view: (data) => data,
  limitsMs: () => [THIEF_LIMIT_MS],
  outcome: ([done]) => coinsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con un’altra fiera',
  firstLevel: ({ levels }) => ({ levels: levels.slice(0, 2) }),
})

// ---------------------------------------------------------------- Lo schemino

function Guide() {
  const { shape } = useCurrentUser().avatar
  // Mentre si leggono le regole si prepara la scena: quando si comincia è già pronta.
  useEffect(() => void loadScene().then(({ prepare }) => prepare(shape)), [shape])
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {LESSONS.map(({ text, level, me, trail, bag }, i) => (
          <li key={text}>
            <div className={css.guide}>
              <Plan level={level} me={me} trail={trail} bag={bag} view={LESSON_VIEW} label={text} />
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

type Entry = ChallengeEntryDto<ThiefMove>

function Comparison({ results }: { results: VisibleResults<ThiefData, ThiefMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="L’ultimo livello">
        <h3>L’ultimo livello</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
                <div className={css.small}>
                  <Final data={data} stats={mine} label={`La strada di ${nameOf(entry)}`} color={AVATAR_FILL[entry.player.avatar.color]} />
                </div>
                <p>
                  Livello {mine.end.level + 1}: {mine.why.charAt(0).toLowerCase() + mine.why.slice(1)}
                </p>
                <Numbers stats={mine} />
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'gettone' : 'gettoni' })}
        detail={(entry: Entry) => `in ${secondsText(stats.get(entry.player.id)?.used ?? 0)}`}
      />
    </>
  )
}

export const thiefClient: ClientGame<ThiefData, ThiefMove, ThiefData, ThiefMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: coinsText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di gettoni vince chi ci ha messo meno.',
}
