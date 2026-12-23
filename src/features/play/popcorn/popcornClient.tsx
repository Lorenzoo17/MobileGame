import { useEffect, useMemo, useRef, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  advance,
  countPopcorn,
  generatePopcornData,
  HITS,
  levelOf,
  opening,
  POPCORN_LIMIT_MS,
  replay,
  SHOCK_MS,
  tap,
  zoneAt,
  type Dial,
  type Hit,
  type Play as Machine,
  type PopcornData,
  type PopcornMove,
} from '../../../../shared/popcorn.ts'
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
import { COLORS, Gauge, moveGauge } from './Gauge.tsx'
import { Kettle } from './Kettle.tsx'
import css from './popcornClient.module.css'

/** Quanto resta fermo l'ago dopo un colpo buono, prima del quadrante nuovo. */
const HOLD_MS = 300
/** Quando si brucia si resta un attimo a guardare dove si è fermato l'ago. */
const END_PAUSE_MS = 2_200
const NO_MOVE: PopcornMove = { taps: [] }

const popcornText = (n: number) => `${n} popcorn`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: PopcornData, move: PopcornMove | null) => countPopcorn(data, move ?? NO_MOVE)?.score ?? 0
const ENDINGS = { rosso: 'Popcorn bruciati!', tempo: 'Tempo finito!', finito: 'Secchielli finiti!' }
/** Al centro: la fascia si prende quasi in mezzo. */
const CENTER = 0.2
const praise = ({ off, kind }: Hit) => (Math.abs(off) <= CENTER ? 'Perfetto!' : kind === 'azzurro' ? 'Doppio!' : 'Bene!')
const zoneIndex = (dial: Dial, t: number) => {
  const zone = zoneAt(dial, t)
  return zone ? dial.zones.indexOf(zone) : null
}

/** Quello che si vede al posto del quadrante in corso, per un attimo o fino alla fine: l'ago fermo dove si è toccato. */
type Frozen = { dial: number; t: number; until: number }
type Flash = { key: number; text: string; tone: 'buono' | 'vuoto' | 'bruciato'; popcorn: number }

/** Un quadrante dopo l'altro: si tocca dove si vuole, l'ago si ferma. */
function Play({ current, error, onMove }: RoundPlayProps<PopcornData, PopcornMove>) {
  const data = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<PopcornMove>(onMove, current.endsAt, error)
  const [machine, setMachine] = useState<Machine>(() => opening(data))
  const [frozen, setFrozen] = useState<Frozen | null>(null)
  const [flash, setFlash] = useState<Flash | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  const game = useRef({ machine, taps: [] as number[], frozen: null as Frozen | null, over: false, tick: 0 })

  const freeze = (value: Frozen | null) => {
    game.current.frozen = value
    setFrozen(value)
  }
  const finish = (next: Machine) => {
    const g = game.current
    const { why, at } = next.over!
    g.over = true
    if (why === 'finito') {
      play('game.win')
      return sender.sendAfter({ taps: g.taps }, 900)
    }
    freeze({ dial: next.dial, t: at - next.start, until: Infinity })
    setFlash({ key: at, text: ENDINGS[why], tone: 'bruciato', popcorn: 0 })
    play('popcorn.burn')
    play('game.over', { after: 800 })
    sender.sendAfter({ taps: g.taps }, END_PAUSE_MS)
  }

  const frame = () => {
    const g = game.current
    if (g.over) return
    const t = Date.now() - openedAt
    if (g.frozen && t >= g.frozen.until) freeze(null)
    const next = advance(g.machine, Math.floor(t))
    if (next !== g.machine) {
      g.machine = next
      setMachine(next)
      return finish(next)
    }
    if (g.frozen || !svg.current) return
    const m = g.machine
    const dial = data.dials[m.dial]!
    const left = Math.max(0, Math.min(1, (m.end - Math.max(t, m.start)) / dial.ms))
    moveGauge(svg.current, dial, t - m.start, left)
    // Verso la fine si sente il tempo che scappa, sempre più fitto.
    const beat = left < 0.12 ? 2 : left < 0.24 ? 1 : 0
    if (beat > g.tick) play('game.tick')
    g.tick = beat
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

  /** Ferma l'ago: conta il momento del tocco, non quello in cui il telefono ha finito di pensarci. */
  const stop = (lateMs: number) => {
    const g = game.current
    if (g.over) return
    const before = g.machine
    const t = Math.max((g.taps.at(-1) ?? 0) + 1, Math.round(Date.now() - openedAt - Math.max(0, Math.min(60, lateMs))))
    const next = tap(data, before, t)
    if (!next) return
    g.machine = next
    g.taps = [...g.taps, t]
    g.tick = 0
    sender.latest.current = { taps: g.taps }
    setMachine(next)
    const hit = next.hits.length > before.hits.length ? next.hits.at(-1)! : null
    if (hit) {
      const full = next.hits.length % HITS === 0
      freeze({ dial: before.dial, t: t - before.start, until: t + (full ? HOLD_MS + 420 : HOLD_MS) })
      setFlash({ key: t, text: full ? 'Pieno!' : praise(hit), tone: 'buono', popcorn: hit.popcorn })
      play(hit.kind === 'azzurro' ? 'popcorn.blue' : 'popcorn.pop', { n: hit.popcorn / (hit.kind === 'azzurro' ? 2 : 1) - 10 })
      if (full) play('popcorn.full', { n: levelOf(before.dial) % 8, after: 160 })
    } else if (!next.over) {
      setFlash({ key: t, text: 'A vuoto!', tone: 'vuoto', popcorn: 0 })
      play('popcorn.miss')
    }
    if (next.over) finish(next)
  }

  const shown = frozen?.dial ?? machine.dial
  const dial = data.dials[shown]!
  // Finché si guarda l'ultimo colpo del secchiello, il secchiello pieno resta lì.
  const filled = frozen && !machine.over && machine.dial > shown ? (shown % HITS) + 1 : machine.over?.why === 'finito' ? HITS : shown % HITS
  const lost = machine.over && machine.over.why !== 'finito' ? machine.over.why : null
  // La luce resta accesa finché l'ago è fermo; a vuoto, finché dura la scossa.
  const light = lost ? 'bruciato' : frozen ? 'buono' : flash?.tone === 'vuoto' && machine.shock === flash.key + SHOCK_MS ? 'vuoto' : null
  const burst = useMemo(() => (flash?.popcorn ? { key: flash.key, popcorn: flash.popcorn } : null), [flash])
  return (
    <div
      className={css.play}
      data-sound="none"
      onPointerDown={(event) => {
        event.preventDefault()
        stop(performance.now() - event.timeStamp)
      }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <NightFair fill rides={false} sign={<span className={css.order}>{lost ? 'Che peccato!' : 'Ferma l’ago sul verde'}</span>}>
        <div className={css.machine}>
          <p className={css.numbers}>
            <span>
              <b>{machine.popcorn}</b> popcorn
            </span>
            <span>
              Livello <b>{levelOf(shown) + 1}</b>
            </span>
          </p>
          <div className={css.kettle}>
            <Kettle hits={filled} burst={burst} burnt={!!lost} />
            {flash && (
              <p key={flash.key} className={`${css.flash} ${css[flash.tone]}`}>
                {flash.text} {flash.popcorn > 0 && <b>+{flash.popcorn}</b>}
              </p>
            )}
          </div>
          <div key={flash?.tone === 'buono' ? 'fermo' : flash?.key} className={flash && flash.tone !== 'buono' ? css.shake : undefined}>
            <Gauge
              key={shown}
              dial={dial}
              left={HITS - filled}
              t={frozen ? frozen.t : 0}
              heat={lost === 'tempo' ? 0 : 1}
              light={light}
              lit={frozen ? zoneIndex(dial, frozen.t) : null}
              svg={svg}
              label="Il quadrante della macchina dei popcorn, con l’ago che va avanti e indietro"
            />
          </div>
          <button type="button" className={css.stop} disabled={!!machine.over} onClick={(event) => event.detail === 0 && stop(0)}>
            Ferma!
          </button>
        </div>
        <FormError message={error} />
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: PopcornData, move: PopcornMove | null) {
  const end = replay(data, move ?? NO_MOVE) ?? replay(data, NO_MOVE)!
  const dial = data.dials[end.dial]!
  return {
    popcorn: end.popcorn,
    hits: end.hits,
    centered: end.hits.filter((hit) => Math.abs(hit.off) <= CENTER).length,
    blue: end.hits.filter((hit) => hit.kind === 'azzurro').length,
    used: end.hits.at(-1)?.at ?? 0,
    dial,
    left: HITS - (end.hits.length % HITS),
    level: levelOf(end.dial) + 1,
    t: end.over.at - end.start,
    burnt: end.over.why !== 'finito',
    why: ENDINGS[end.over.why],
  }
}
type Stats = ReturnType<typeof statsOf>

const Final = ({ stats, name }: { stats: Stats; name: string }) => (
  <div className={css.final}>
    <Gauge
      dial={stats.dial}
      left={stats.left}
      t={stats.t}
      heat={stats.why === ENDINGS.tempo ? 0 : 0.6}
      light={stats.burnt ? 'bruciato' : 'buono'}
      label={name}
    />
  </div>
)

/** Tutti i colpi buoni su una fascia sola: più le righe stanno in mezzo, più popcorn sono usciti. */
const Aim = ({ stats, name }: { stats: Stats; name: string }) => (
  <svg viewBox="0 0 200 34" className={css.aim} role="img" aria-label={name}>
    <rect x={2} y={2} width={196} height={30} rx={8} fill="#2f9e52" stroke="#1d1445" strokeWidth={4} />
    <rect x={100 - 94 * CENTER} y={4} width={188 * CENTER} height={26} fill={COLORS.verde} />
    {stats.hits.map(({ at, off, kind }) => (
      <path
        key={at}
        d={`M ${100 + off * 92} 7 L ${100 + off * 92} 27`}
        stroke={kind === 'azzurro' ? '#cfe6ff' : '#ffffff'}
        strokeWidth={3.4}
        strokeLinecap="round"
        opacity={0.85}
      />
    ))}
  </svg>
)

const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Colpi</dt>
      <dd>{stats.hits.length}</dd>
    </div>
    <div>
      <dt>Al centro</dt>
      <dd>{stats.centered}</dd>
    </div>
    <div>
      <dt>Azzurri</dt>
      <dd>{stats.blue}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<PopcornData, PopcornMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{popcornText(stats.popcorn)}</p>
      <div className={css.summary}>
        <Final stats={stats} name="L’ultimo quadrante, com’è finito" />
        <Numbers stats={stats} />
      </div>
      <Aim stats={stats} name="Dove sono finiti i colpi buoni" />
    </div>
  )
}

const popcornRounds: RoundGame<PopcornData, PopcornMove> = {
  bare: true,
  stepLabel: () => 'Macchina',
  stepDetail: ({ view, move }) => popcornText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(popcornRounds)

const Practice = makePractice<PopcornData, PopcornData, PopcornMove>(popcornRounds, {
  generate: () => generatePopcornData(),
  view: (data) => data,
  limitsMs: () => [POPCORN_LIMIT_MS],
  outcome: ([done]) => popcornText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri quadranti',
  firstLevel: ({ dials }) => ({ dials: dials.slice(0, 3 * HITS) }),
})

// ---------------------------------------------------------------- Lo schemino

const lesson = (zones: Dial['zones']): Dial => ({
  zones,
  sweepMs: 1_000,
  right: false,
  uneven: 0,
  slide: 0,
  slideMs: 1,
  steam: null,
  ms: 3_000,
})
const COLORFUL: Dial['zones'] = [
  { kind: 'rosso', from: 90, to: 220 },
  { kind: 'verde', from: 380, to: 620 },
  { kind: 'azzurro', from: 780, to: 890 },
]
const LESSONS = [
  { text: 'Popcorn', t: 500, light: 'buono', lit: null },
  { text: 'Il doppio', t: 835, light: 'buono', lit: null },
  { text: 'Bruciati', t: 155, light: 'bruciato', lit: null },
] as const
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      {LESSONS.map(({ text, t, light }) => (
        <li key={text}>
          <div className={css.guide}>
            <Gauge dial={lesson(COLORFUL)} left={light === 'buono' ? 2 : 3} t={t} heat={0.7} light={light} label={text} />
          </div>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<PopcornMove>

function Comparison({ results }: { results: VisibleResults<PopcornData, PopcornMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="I colpi e l’ultimo quadrante">
        <h3>I colpi e l’ultimo quadrante</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                </figcaption>
                <Aim stats={mine} name={`I colpi buoni di ${nameOf(entry)}`} />
                <Final stats={mine} name={`L’ultimo quadrante di ${nameOf(entry)}`} />
                <p>
                  Livello {mine.level}: {mine.why.toLowerCase()}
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
        score={(entry: Entry) => ({ value: String(entry.score), unit: 'popcorn' })}
        detail={(entry: Entry) => `in ${secondsText(stats.get(entry.player.id)?.used ?? 0)}`}
      />
    </>
  )
}

export const popcornClient: ClientGame<PopcornData, PopcornMove, PopcornData, PopcornMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: popcornText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di popcorn vince chi ci ha messo meno.',
}
