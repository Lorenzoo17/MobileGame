import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  BACK_MS,
  countCoins,
  generateLockData,
  LOCK_LIMIT_MS,
  opening,
  push,
  pushAt,
  replay,
  type Lock,
  type LockData,
  type LockMove,
  type Opened,
  type Play as Machine,
  type Push,
} from '../../../../shared/lock.ts'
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
import { Chest } from './Chest.tsx'
import { LockArt, moveLock, RADIUS } from './LockArt.tsx'
import css from './lockClient.module.css'

/** Quando la forcina si rompe si resta un attimo a guardare dov'era il punto giusto. */
const END_PAUSE_MS = 2_600
const NO_MOVE: LockMove = { pushes: [] }

const coinsText = (n: number) => `${n} ${n === 1 ? 'gettone' : 'gettoni'}`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: LockData, move: LockMove | null) => countCoins(data, move ?? NO_MOVE)?.score ?? 0
const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

type Hold = { at: number; angle: number; open: number; jam: number | null; end: number; jammed: boolean; creaks: number }
type Flash = { key: number; text: string; coins: number }

/** Uno scrigno dopo l'altro: si gira la forcina trascinando intorno alla serratura, si tiene premuto per aprire. */
function Play({ current, error, onMove }: RoundPlayProps<LockData, LockMove>) {
  const data = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<LockMove>(onMove, current.endsAt, error)
  const [machine, setMachine] = useState<Machine>(opening)
  /** Lo scrigno appena aperto resta lì finché non arriva quello dopo. */
  const [won, setWon] = useState<{ lock: number; stage: number; angle: number; until: number } | null>(null)
  const [holding, setHolding] = useState<'gira' | 'bloccata' | null>(null)
  const [flash, setFlash] = useState<Flash | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const grip = useRef<{ id: number; last: number | null } | null>(null)
  const game = useRef({
    machine,
    pushes: [] as Push[],
    angle: 0,
    hold: null as Hold | null,
    /** Da dove torna indietro la serratura quando si lascia. */
    back: { turned: 0, at: 0 },
    won,
    over: false,
    click: 0,
  })

  const commit = (held: number) => {
    const g = game.current
    const hold = g.hold!
    const before = g.machine
    const one: Push = [hold.at, hold.angle, held]
    const next = push(data, before, one)
    g.hold = null
    setHolding(null)
    if (!next) return
    const until = hold.at + held
    g.machine = next
    g.pushes = [...g.pushes, one]
    g.back = { turned: Math.min(hold.open, held / data.locks[before.lock]!.turnMs), at: until }
    sender.latest.current = { pushes: g.pushes }
    setMachine(next)
    const opened = next.opened.length > before.opened.length ? next.opened.at(-1)! : null
    if (opened) {
      g.won = { lock: before.lock, stage: before.stage, angle: hold.angle, until: next.over ? Infinity : next.start - 300 }
      setWon(g.won)
      setFlash({ key: until, text: opened.coins >= 88 ? 'Perfetto!' : 'Aperto!', coins: opened.coins })
      play('lock.open', { n: before.lock % 8 })
    } else if (next.stage > before.stage) {
      setFlash({ key: until, text: 'Ancora una!', coins: 0 })
      play('lock.half')
    }
    if (!next.over) return
    g.over = true
    if (next.over.why === 'finito') {
      play('game.win')
      return sender.sendAfter({ pushes: g.pushes }, 900)
    }
    play('lock.break')
    play('game.over', { after: 800 })
    sender.sendAfter({ pushes: g.pushes }, END_PAUSE_MS)
  }

  const frame = () => {
    const g = game.current
    const t = Date.now() - openedAt
    if (g.won && t >= g.won.until) {
      g.won = null
      g.angle = 0
      g.back = { turned: 0, at: 0 }
      setWon(null)
    }
    if (g.hold && t - g.hold.at >= g.hold.end) commit(g.hold.end)
    const m = g.machine
    const lock = data.locks[m.lock]!
    let turned = 0
    let worn = m.worn
    const { hold } = g
    if (hold) {
      const held = Math.max(0, t - hold.at)
      turned = Math.min(hold.open, held / lock.turnMs)
      if (hold.jam !== null && held >= hold.jam) {
        worn += held - hold.jam
        if (!hold.jammed) {
          hold.jammed = true
          setHolding('bloccata')
        }
        // Scricchiola, sempre più acuta verso la fine.
        const creak = Math.floor((held - hold.jam) / 150) + 1
        if (creak > hold.creaks) {
          hold.creaks = creak
          play('lock.jam', { n: Math.round((8 * worn) / lock.toughMs) })
        }
      }
    } else if (g.won) turned = 1
    else if (g.over) turned = g.back.turned
    else turned = g.back.turned * Math.max(0, 1 - (t - g.back.at) / BACK_MS)
    if (svg.current) moveLock(svg.current, g.won ? g.won.angle : g.angle, turned)
    if (bar.current && !g.won) {
      const left = Math.max(0, 1 - worn / lock.toughMs)
      bar.current.style.transform = `scaleX(${left.toFixed(3)})`
      bar.current.style.background = left > 0.55 ? '#5fd87a' : left > 0.28 ? '#ffd43b' : '#ff4b3a'
    }
  }
  const frameRef = useRef(frame)
  frameRef.current = frame
  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let id = requestAnimationFrame(function loop() {
      frameRef.current()
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [openedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- La forcina

  const turn = (by: number) => {
    const g = game.current
    if (g.hold || g.won || g.over) return
    g.angle = clamp(g.angle + by, data.locks[g.machine.lock]!.span)
    const click = Math.round(g.angle / 75)
    if (click !== g.click) play('lock.tick')
    g.click = click
  }
  /** L'angolo del dito intorno al centro della serratura; null = troppo vicino al centro per capirlo. */
  const fingerAt = (event: PointerEvent) => {
    const center = (svg.current?.querySelector('[data-part=pin]')?.parentElement as SVGGElement | null | undefined)?.getScreenCTM()
    if (!center) return null
    const [x, y] = [event.clientX - center.e, event.clientY - center.f]
    return Math.hypot(x, y) < 26 ? null : (Math.atan2(x, -y) * 1_800) / Math.PI
  }
  const onDown = (event: PointerEvent<HTMLDivElement>) => {
    event.preventDefault()
    if (grip.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    grip.current = { id: event.pointerId, last: fingerAt(event) }
  }
  const onDrag = (event: PointerEvent) => {
    const g = grip.current
    if (g?.id !== event.pointerId) return
    const now = fingerAt(event)
    if (now !== null && g.last !== null) turn(((now - g.last + 5_400) % 3_600) - 1_800)
    g.last = now
  }
  const onDrop = (event: PointerEvent) => {
    if (grip.current?.id === event.pointerId) grip.current = null
  }

  // ---- La serratura

  const press = () => {
    const g = game.current
    if (g.hold || g.over || g.won) return
    const at = Math.max(g.machine.free, Math.round(Date.now() - openedAt))
    const angle = Math.round(g.angle)
    g.hold = { at, angle, ...pushAt(data, g.machine, angle), jammed: false, creaks: 0 }
    setHolding('gira')
    play('lock.turn')
  }
  const release = () => {
    const g = game.current
    if (!g.hold) return
    const held = Math.round(Date.now() - openedAt) - g.hold.at
    if (held > 0) return commit(Math.min(held, g.hold.end))
    g.hold = null
    setHolding(null)
  }
  // Se si esce dall'app mentre si tiene premuto, si lascia.
  const releaseRef = useRef(release)
  releaseRef.current = release
  useEffect(() => {
    const leave = () => releaseRef.current()
    window.addEventListener('blur', leave)
    document.addEventListener('visibilitychange', leave)
    return () => {
      window.removeEventListener('blur', leave)
      document.removeEventListener('visibilitychange', leave)
    }
  }, [])
  const isPress = (event: KeyboardEvent) => event.key === ' ' || event.key === 'Enter'

  const lost = machine.over?.why === 'rotta'
  const shown = won?.lock ?? machine.lock
  const lock = data.locks[shown]!
  const stage = won?.stage ?? machine.stage
  const jammed = holding === 'bloccata'
  return (
    <div className={css.play} data-sound="none" onContextMenu={(e) => e.preventDefault()}>
      <NightFair
        fill
        rides={false}
        sign={
          <span className={css.order}>
            {lost ? 'Forcina rotta!' : won ? 'Scrigno aperto!' : jammed ? 'Bloccata: lascia!' : 'Cerca il punto giusto'}
          </span>
        }
      >
        <div className={css.table}>
          <p className={css.numbers}>
            <span>
              <b>{machine.coins}</b> gettoni
            </span>
            <span>
              Livello <b>{shown + 1}</b>
            </span>
          </p>
          <div
            className={css.area}
            role="group"
            tabIndex={0}
            aria-label="La forcina: gira intorno alla serratura"
            onPointerDown={onDown}
            onPointerMove={onDrag}
            onPointerUp={onDrop}
            onPointerCancel={onDrop}
            onKeyDown={(event) => {
              if (event.key === 'ArrowLeft') turn(-15)
              if (event.key === 'ArrowRight') turn(15)
            }}
          >
            <Chest
              n={shown}
              open={!!won}
              turns={lock.spots.length}
              done={won ? lock.spots.length : machine.stage}
              svg={svg}
              label={`Lo scrigno numero ${shown + 1}, con la sua serratura`}
            >
              <LockArt
                lock={lock}
                stage={stage}
                tries={won ? [] : machine.tries}
                angle={won?.angle ?? game.current.angle}
                turned={won ? 1 : 0}
                jammed={jammed}
                broken={lost}
                answer={lost}
              />
            </Chest>
            {flash && (
              <p key={flash.key} className={css.flash}>
                {flash.text} {flash.coins > 0 && <b>+{flash.coins}</b>}
              </p>
            )}
            {lost && <p className={css.lost}>Forcina rotta!</p>}
          </div>
          <div className={css.panel}>
            <p className={css.wear}>
              Forcina
              <span>
                <span ref={bar} />
              </span>
            </p>
            <button
              type="button"
              className={jammed ? `${css.hold} ${css.alarm}` : css.hold}
              disabled={!!machine.over}
              onPointerDown={(event) => {
                event.preventDefault()
                event.currentTarget.setPointerCapture(event.pointerId)
                press()
              }}
              onPointerUp={release}
              onPointerCancel={release}
              onKeyDown={(event) => isPress(event) && !event.repeat && press()}
              onKeyUp={(event) => isPress(event) && release()}
            >
              {jammed ? 'Lascia!' : 'Tieni premuto'}
            </button>
          </div>
        </div>
        <FormError message={error} />
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: LockData, move: LockMove | null) {
  const pushes = move?.pushes ?? []
  const end = replay(data, { pushes }) ?? opening()
  const sum = (of: (one: Opened) => number) => end.opened.reduce((total, one) => total + of(one), 0)
  const count = end.opened.length
  return {
    end,
    lock: data.locks[end.lock]!,
    angle: pushes.at(-1)?.[1] ?? 0,
    turned: end.tries.at(-1)?.turned ?? 0,
    broken: end.over?.why === 'rotta',
    count,
    used: sum((one) => one.ms),
    each: count ? secondsText(sum((one) => one.ms) / count) : '–',
    tries: count ? (sum((one) => one.tries + 1) / count).toLocaleString('it-IT', { maximumFractionDigits: 1 }) : '–',
    why: end.over?.why === 'rotta' ? 'Forcina rotta!' : end.over ? 'Scrigni finiti!' : 'Tempo finito!',
  }
}
type Stats = ReturnType<typeof statsOf>

const Face = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <svg viewBox={`${-RADIUS - 4} ${-RADIUS - 4} ${2 * RADIUS + 8} ${2 * RADIUS + 8}`} role="img" aria-label={label}>
    {children}
  </svg>
)
/** L'ultima serratura, con il punto giusto in verde. */
const Final = ({ stats, name }: { stats: Stats; name: string }) => (
  <div className={css.final}>
    <Face label={name}>
      <LockArt
        lock={stats.lock}
        stage={stats.end.stage}
        tries={stats.end.tries}
        angle={stats.angle}
        turned={stats.turned}
        broken={stats.broken}
        answer
      />
    </Face>
  </div>
)

const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Scrigni</dt>
      <dd>{stats.count}</dd>
    </div>
    <div>
      <dt>Per scrigno</dt>
      <dd>{stats.each}</dd>
    </div>
    <div>
      <dt>Prove l’uno</dt>
      <dd>{stats.tries}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<LockData, LockMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{coinsText(stats.end.coins)}</p>
      <div className={css.summary}>
        <Final stats={stats} name="L’ultima serratura: in verde il punto giusto" />
        <Numbers stats={stats} />
      </div>
    </div>
  )
}

const lockRounds: RoundGame<LockData, LockMove> = {
  bare: true,
  stepLabel: () => 'Scrigni',
  stepDetail: ({ view, move }) => coinsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(lockRounds)

const Practice = makePractice<LockData, LockData, LockMove>(lockRounds, {
  generate: () => generateLockData(),
  view: (data) => data,
  limitsMs: () => [LOCK_LIMIT_MS],
  outcome: ([done]) => coinsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri scrigni',
  firstLevel: ({ locks }) => ({ locks: locks.slice(0, 3) }),
})

// ---------------------------------------------------------------- Lo schemino

const LESSON: Lock = { span: 900, spots: [450], decoy: null, sweet: 110, near: 700, turnMs: 600, toughMs: 1_500, marks: 9 }
const LESSONS = [
  { text: 'Gira', angle: -300, turned: 0, tries: [], broken: false, answer: false },
  {
    text: 'Quasi!',
    angle: 180,
    turned: 0.62,
    tries: [
      { angle: -300, turned: 0.08 },
      { angle: 180, turned: 0.62 },
    ],
    broken: false,
    answer: false,
  },
  { text: 'Aperto', angle: 450, turned: 1, tries: [], broken: false, answer: true },
]
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      {LESSONS.map(({ text, ...lesson }) => (
        <li key={text}>
          <div className={css.guide}>
            <Face label={text}>
              <LockArt lock={LESSON} stage={0} {...lesson} />
            </Face>
          </div>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<LockMove>

function Comparison({ results }: { results: VisibleResults<LockData, LockMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="L’ultima serratura">
        <h3>L’ultima serratura</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <Final stats={mine} name={`L’ultima serratura di ${nameOf(entry)}: in verde il punto giusto`} />
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
                <p>
                  Livello {mine.end.lock + 1}: {mine.why.toLowerCase()}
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

export const lockClient: ClientGame<LockData, LockMove, LockData, LockMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: coinsText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di gettoni vince chi ci ha messo meno.',
}
