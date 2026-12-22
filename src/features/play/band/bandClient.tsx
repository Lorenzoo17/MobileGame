import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  bandAccuracy,
  countBand,
  generateBandData,
  gradeOf,
  LANES,
  limitOf,
  MAX_PRESSES,
  openingOf,
  perform,
  timesOf,
  type BandData,
  type BandMove,
  type Press,
  type Show,
} from '../../../../shared/band.ts'
import { backingOf, playerNote } from '../../../audio/band.ts'
import { askLive, hold, play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import { STRANGERS, useGuests } from '../fair/guests.ts'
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
import css from './bandClient.module.css'
import { LANE_COLORS, LANE_NAMES, Musician } from './Musician.tsx'
import { Sheet } from './Sheet.tsx'
import { Stage } from './Stage.tsx'

/** Finito il brano si resta un attimo a sentire gli applausi. */
const END_PAUSE_MS = 1_900
const NO_MOVE: BandMove = { presses: [] }

const number = (n: number) => n.toLocaleString('it-IT')
const pointsText = (n: number) => `${number(n)} ${n === 1 ? 'punto' : 'punti'}`
const scoreOf = (data: BandData, move: BandMove | null) => countBand(data, move ?? NO_MOVE)?.score ?? 0

/** Sul computer: le frecce, i numeri, o tre tasti vicini. */
const KEYS: Record<string, number> = {
  ArrowLeft: 0,
  ArrowDown: 1,
  ArrowRight: 2,
  Digit1: 0,
  Digit2: 1,
  Digit3: 2,
  KeyA: 0,
  KeyS: 1,
  KeyD: 2,
}

/** I tocchi come si mandano: un dito ancora giù si conta fino ad adesso. */
const closed = (presses: readonly Press[], now: number): BandMove => ({
  presses: presses.map(([lane, down, up]) => [lane, down, Number.isFinite(up) ? up : Math.max(down, now)]),
})

const EMPTY: Show = { marks: [], score: 0, combo: 0, longest: 0, errors: 0 }

function Play({ current, error, onMove }: RoundPlayProps<BandData, BandMove>) {
  const data = current.view
  const guestOf = useGuests()
  const sender = useRoundSender<BandMove>(onMove, current.endsAt, error)
  // Il tempo del brano si misura con l'orologio più preciso del telefono, lo stesso che segna i tocchi.
  const [zero] = useState(() => performance.now() - (Date.now() - (current.endsAt - current.limitMs)))
  const [frame, setFrame] = useState<{ t: number; show: Show }>({ t: 0, show: EMPTY })
  const [over, setOver] = useState(false)
  const presses = useRef<Press[]>([])
  /** Per ogni corsia, il tocco ancora giù e la nota che sta suonando. */
  const open = useRef<({ index: number; stop: () => void } | null)[]>(Array.from({ length: LANES }, () => null))
  const fingers = useRef(new Map<number | string, number>())
  const heard = useRef({ missed: 0, times: 1 })
  const finished = useRef(false)

  /** Il momento di un tocco: quello vero, non quello in cui il browser ce lo dice. */
  const timeOf = (event: { timeStamp: number }) => {
    const now = performance.now()
    const at = now - event.timeStamp > 0 && now - event.timeStamp < 200 ? event.timeStamp : now
    return Math.max(0, Math.round(at - zero))
  }

  const release = (lane: number, at: number) => {
    const held = open.current[lane]
    if (!held) return
    open.current[lane] = null
    presses.current = presses.current.map((p, i): Press => (i === held.index ? [p[0], p[1], Math.max(p[1], at)] : p))
    held.stop()
    sender.latest.current = closed(presses.current, at)
  }

  const press = (lane: number, time: number) => {
    if (finished.current || presses.current.length >= MAX_PRESSES) return
    // Sempre dopo l'ultimo tocco: in ordine, e su una corsia un dito alla volta.
    const down = Math.max(time, presses.current.at(-1)?.[1] ?? 0)
    if (open.current[lane]) release(lane, down - 1)
    if (presses.current.some(([l, , up]) => l === lane && up >= down)) return
    const index = presses.current.length
    presses.current = [...presses.current, [lane, down, Infinity]]
    sender.latest.current = closed(presses.current, down)
    const mark = perform(data, presses.current, down).marks.find((m) => m.press === index)
    let stop: () => void = () => undefined
    if (mark?.kind === 'presa') {
      const note = data.notes[mark.note!]!
      const left = note.hold ? (note.at + note.hold - down) / 1000 : 0.22
      const end = hold(playerNote(note, left, gradeOf(mark.off) === 'perfetta' ? 1 : 0.5))
      // Una nota corta finisce da sola; una lunga si ferma quando si alza il dito.
      if (note.hold) stop = end
    } else if (mark) play('band.flat', { n: lane, pan: (lane - 1) * 0.4 })
    open.current[lane] = { index, stop }
  }

  const tick = () => {
    const t = Math.max(0, performance.now() - zero)
    const show = perform(data, presses.current, t)
    const missed = show.marks.filter((m) => m.kind === 'saltata')
    if (missed.length > heard.current.missed) play('band.flat', { n: missed.at(-1)!.lane, level: 0.45 })
    const times = timesOf(show.combo)
    if (times > heard.current.times) play('band.cheer')
    heard.current = { missed: missed.length, times }
    setFrame({ t, show })
    if (t < data.end || finished.current) return
    finished.current = true
    open.current.forEach((_, lane) => release(lane, Math.round(t)))
    play('band.applause', { n: bandAccuracy(data, show.score) / 100 })
    setOver(true)
    sender.sendAfter(closed(presses.current, Math.round(t)), END_PAUSE_MS)
  }
  const live = useRef({ tick, press, release })
  live.current = { tick, press, release }

  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let id = requestAnimationFrame(function loop() {
      live.current.tick()
      if (!finished.current) id = requestAnimationFrame(loop)
    })
    const stopMusic = askLive(backingOf(data), () => performance.now() - zero)
    const held = open.current
    return () => {
      cancelAnimationFrame(id)
      stopMusic()
      for (const note of held) note?.stop()
    }
  }, [data, zero]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const lane = KEYS[event.code]
      if (lane === undefined || event.ctrlKey || event.metaKey || event.altKey) return
      event.preventDefault()
      if (!event.repeat) live.current.press(lane, timeOf(event))
    }
    const up = (event: KeyboardEvent) => {
      const lane = KEYS[event.code]
      if (lane !== undefined) live.current.release(lane, timeOf(event))
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [zero]) // eslint-disable-line react-hooks/exhaustive-deps

  const onDown = (event: PointerEvent, lane: number) => {
    event.preventDefault()
    fingers.current.set(event.pointerId, lane)
    press(lane, timeOf(event.nativeEvent))
  }
  const onUp = (event: PointerEvent) => {
    const lane = fingers.current.get(event.pointerId)
    if (lane === undefined) return
    fingers.current.delete(event.pointerId)
    // Se intanto un altro dito ha toccato lo stesso musicista, vale quello.
    if (![...fingers.current.values()].includes(lane)) release(lane, timeOf(event.nativeEvent))
  }

  const { t, show } = frame
  const times = timesOf(show.combo)
  const waiting = t < data.bars[1]!.at && show.score === 0
  const sign = useMemo(
    () => (
      <>
        <span className={css.sign}>
          <b className={css.points}>{number(show.score)}</b>
          <span className={css.combo}>
            {waiting ? (
              'Tocca a tempo!'
            ) : (
              <>
                {show.combo} di fila <b className={times > 1 ? css.times : `${css.times} ${css.single}`}>×{times}</b>
              </>
            )}
          </span>
        </span>
        <FormError message={error} />
      </>
    ),
    [show.score, show.combo, times, waiting, error],
  )
  return (
    <div className={css.play}>
      <NightFair fill sign={sign}>
        <div className={css.song} aria-hidden="true">
          <i style={{ width: `${Math.min(100, (100 * t) / data.end)}%` }} />
        </div>
        <Stage data={data} t={t} show={show} presses={presses.current} guestOf={guestOf} onDown={onDown} onUp={onUp} />
      </NightFair>
      {over && <p className={css.over}>Applausi!</p>}
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

/** I numeri del concerto, uguali nel riepilogo e nel confronto. */
function statsOf(data: BandData, move: BandMove | null) {
  const show = perform(data, (move ?? NO_MOVE).presses)
  const taken = show.marks.filter((m) => m.kind === 'presa')
  const count = (...grades: string[]) => taken.filter((m) => grades.includes(gradeOf(m.off))).length
  return {
    show,
    perfect: count('perfetta'),
    good: count('buona'),
    fair: count('presto', 'tardi'),
    lost: data.notes.length - taken.length,
    waste: show.marks.filter((m) => m.kind === 'vuoto').length,
    /** Quante note prese per ogni musicista, in percentuale. */
    lanes: LANE_NAMES.map((_, lane) => {
      const all = data.notes.filter((n) => n.lane === lane).length
      return all ? Math.floor((100 * taken.filter((m) => m.lane === lane).length) / all) : 100
    }),
  }
}
type Stats = ReturnType<typeof statsOf>

const ROWS: { label: string; value: (s: Stats) => number }[] = [
  { label: 'Perfette', value: (s) => s.perfect },
  { label: 'Buone', value: (s) => s.good },
  { label: 'Presto o tardi', value: (s) => s.fair },
  { label: 'Perse', value: (s) => s.lost },
  { label: 'Tocchi a vuoto', value: (s) => s.waste },
  { label: 'Fila più lunga', value: (s) => s.show.longest },
]
const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    {ROWS.map(({ label, value }) => (
      <div key={label}>
        <dt>{label}</dt>
        <dd>{value(stats)}</dd>
      </div>
    ))}
  </dl>
)

function Reveal({ done }: RoundRevealProps<BandData, BandMove>) {
  const guestOf = useGuests()
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>Il concerto è finito!</p>
      <p>
        <span className={card.big}>{pointsText(stats.show.score)}</span>
      </p>
      <ul className={css.players}>
        {stats.lanes.map((percent, lane) => (
          <li key={LANE_NAMES[lane]} style={{ borderColor: LANE_COLORS[lane] }}>
            <Musician avatar={guestOf(lane).avatar} lane={lane} blow={0.5} label={LANE_NAMES[lane]!} />
            <span>
              <b>{percent}%</b> <small>prese</small>
            </span>
          </li>
        ))}
      </ul>
      <Sheet data={done.view} marks={stats.show.marks} label="Le tue note, una per una" />
      <Numbers stats={stats} />
    </div>
  )
}

const bandRounds: RoundGame<BandData, BandMove> = {
  bare: true,
  stepLabel: () => 'Concerto',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(bandRounds)

const Practice = makePractice<BandData, BandData, BandMove>(bandRounds, {
  generate: () => generateBandData(),
  view: (data) => data,
  limitsMs: (data) => [limitOf(data)],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con un altro brano',
  firstLevel: openingOf,
})

// ---------------------------------------------------------------- Lo schemino

/** Un pezzetto di palco: un musicista solo, con la sua nota. */
function Lesson({ lane, kind }: { lane: number; kind: 'arriva' | 'lunga' | 'fila' }) {
  const color = LANE_COLORS[lane]!
  const ink = { stroke: '#1d1445', strokeWidth: 3 }
  const ball = (y: number, fill: string = color) => (
    <g key={y}>
      <circle cx="50" cy={y} r="10" fill={fill} {...ink} />
      <circle cx="50" cy={y} r="4.5" fill="#ffffff" />
    </g>
  )
  return (
    <div className={css.guide}>
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <path d="M38 0h24l22 100h-68z" fill={color} opacity="0.35" />
        <circle cx="50" cy="48" r="14" fill="#1d1445" stroke="#ffffff" strokeWidth="3.5" />
        {kind === 'arriva' && (
          <>
            {ball(14)}
            <path d="M50 28v5m-4-3l4 4 4-4" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          </>
        )}
        {kind === 'lunga' && (
          <>
            <path d="M44 48V6h12v42" fill="#ffffff" {...ink} />
            {ball(48, '#ffffff')}
          </>
        )}
        {kind === 'fila' && (
          <>
            {[48, 25, 2].map((y) => ball(y))}
            <g transform="rotate(-8 80 24)">
              <rect x="64" y="13" width="32" height="22" rx="8" fill="#7bd88f" {...ink} />
              <text x="80" y="29.5" textAnchor="middle" fontSize="15" fontWeight="900" fill="#1d1445">
                ×3
              </text>
            </g>
          </>
        )}
      </svg>
      <Musician avatar={STRANGERS[lane]!.avatar} lane={lane} blow={kind === 'arriva' ? 0 : 1} />
    </div>
  )
}
const LESSONS = [
  { kind: 'arriva', text: 'Tocca quando arriva' },
  { kind: 'lunga', text: 'Lunga: tieni premuto' },
  { kind: 'fila', text: 'Di fila vale di più' },
] as const
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      {LESSONS.map(({ kind, text }, lane) => (
        <li key={kind}>
          <Lesson lane={lane} kind={kind} />
          <span>{text}</span>
        </li>
      ))}
    </ol>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<BandMove>

function Comparison({ results }: { results: VisibleResults<BandData, BandMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="Lo spartito">
        <h3>Lo spartito</h3>
        {shown.map((entry) => (
          <figure key={entry.player.id} className={css.sheet}>
            <figcaption>
              <Who color={colorOf(entry)} name={nameOf(entry)} />
            </figcaption>
            <Sheet data={data} marks={stats.get(entry.player.id)!.show.marks} label={`Le note di ${nameOf(entry)}, una per una`} />
          </figure>
        ))}
        <p className={css.legend}>
          <span className={css.perfect}>perfetta</span>
          <span className={css.good}>buona</span>
          <span className={css.fair}>presto o tardi</span>
          <span className={css.gone}>persa</span>
        </p>
        <div className={css.side}>
          {shown.map((entry) => (
            <div key={entry.player.id}>
              <Who color={colorOf(entry)} name={nameOf(entry)} />
              <Numbers stats={stats.get(entry.player.id)!} />
            </div>
          ))}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: number(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => `${stats.get(entry.player.id)?.show.longest ?? 0} note di fila`}
      />
    </>
  )
}

export const bandClient: ClientGame<BandData, BandMove, BandData, BandMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: pointsText,
  moveName: { one: 'esibizione', many: 'esibizioni' },
  tiebreakNote: 'A parità di punti vince chi ha fatto meno errori.',
}
