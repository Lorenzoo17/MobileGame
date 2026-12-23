import { Scissors } from 'lucide-react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  answerAt,
  countWires,
  generateWiresData,
  isRight,
  NEXT_MS,
  replay,
  START_MS,
  wiresLimitMs,
  type Cut,
  type Level,
  type WiresData,
  type WiresMove,
} from '../../../../shared/wires.ts'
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
import { Bomb, Burst } from './Bomb.tsx'
import { PART_NAMES } from './look.ts'
import { Panel } from './Panel.tsx'
import { PartIcon } from './PartArt.tsx'
import css from './wiresClient.module.css'

/** Dopo lo scoppio si resta un attimo a guardare qual era il filo giusto. */
const END_PAUSE_MS = 2_900
/** Un interruttore lampeggia un po' prima di spostarsi. */
const WARNING_MS = 500
/** Gli ultimi secondi della miccia. */
const HURRY_MS = 2_000
const NO_MOVE: WiresMove = { cuts: [] }

const levelsText = (n: number) => `${n} ${n === 1 ? 'livello' : 'livelli'}`
const secondsText = (ms: number) => `${(ms / 1000).toLocaleString('it-IT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s`
const scoreOf = (data: WiresData, move: WiresMove | null) => countWires(data, move ?? NO_MOVE)?.score ?? 0

/** Quello che si vede cambiare: il resto (la miccia che brucia) si muove senza ridisegnare i fili. */
type Look = {
  n: number
  phase: 'attesa' | 'gioco' | 'tagliato' | 'scoppio' | 'finito'
  /** L'istante del livello, fermo finché gli interruttori non si spostano. */
  t: number
  warning: string
  hurry: boolean
  shut: boolean
  socket: number | null
  saved: number
}
const FIRST: Look = { n: 0, phase: 'attesa', t: 0, warning: '', hurry: false, shut: true, socket: null, saved: 0 }

/** L'ultimo momento in cui un interruttore si è spostato: finché non cambia, il quadro resta uguale. */
const settledAt = (level: Level, t: number) =>
  Math.max(0, ...level.rows.map(({ lever }) => (lever?.every ? Math.floor(Math.max(0, t) / lever.every) * lever.every : 0)))
const warningsAt = (level: Level, t: number) =>
  level.rows.map(({ lever }) => (lever?.every && t >= 0 && lever.every - (t % lever.every) < WARNING_MS ? 'x' : '-')).join('')

function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useLayoutEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setSize({ width: box.clientWidth, height: box.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    return () => observer.disconnect()
  }, [])
  return { ref, ...size }
}

/** Un livello dopo l'altro, senza fermarsi: si segue il filo e si taglia la presa in fondo. */
function Play({ current, error, onMove }: RoundPlayProps<WiresData, WiresMove>) {
  const { levels } = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<WiresMove>(onMove, current.endsAt, error)
  const [look, setLook] = useState(FIRST)
  const fuse = useRef<HTMLDivElement>(null)
  const { ref, width, height } = useSize()
  const game = useRef({ n: 0, start: openedAt + START_MS, cuts: [] as Cut[], cutAt: null as number | null, over: false, tick: 0, flips: 0 })

  const show = (next: Partial<Look>) =>
    setLook((old) => (Object.entries(next).every(([key, value]) => old[key as keyof Look] === value) ? old : { ...old, ...next }))

  const finish = (phase: 'scoppio' | 'finito', socket: number | null, t: number) => {
    const g = game.current
    g.over = true
    show({ phase, socket, t, warning: '', hurry: false, shut: false })
    if (phase === 'scoppio') {
      play('wires.boom')
      play('game.over', { after: 900 })
    } else play('game.win')
    sender.sendAfter({ cuts: g.cuts }, END_PAUSE_MS)
  }

  /** Porta la partita fino ad adesso. */
  const advance = () => {
    const g = game.current
    if (g.over) return
    const now = Date.now()
    if (g.cutAt !== null) {
      // Tagliato: il pezzo si spegne, cala la saracinesca, e dietro si prepara il quadro dopo.
      const next = g.cutAt + NEXT_MS
      if (now - g.cutAt > 480) show({ shut: true })
      if (now < next - 330) return
      if (g.n + 1 >= levels.length) return finish('finito', null, 0)
      Object.assign(g, { n: g.n + 1, start: next, cutAt: null, tick: 0, flips: 0 })
      show({ n: g.n, phase: 'attesa', t: 0, warning: '', hurry: false, shut: true, socket: null })
    }
    const level = levels[g.n]!
    const t = now - g.start
    const left = Math.max(0, Math.min(1, 1 - t / level.ms))
    fuse.current?.style.setProperty('--left', String(left))
    if (t < 0) return show({ shut: t < -130 })
    if (t > level.ms) return finish('scoppio', null, level.ms)
    const settled = settledAt(level, t)
    if (settled !== g.flips) {
      g.flips = settled
      play('wires.flip')
    }
    const hurry = level.ms - t < HURRY_MS
    // Negli ultimi secondi il ticchettio, sempre più fitto.
    if (hurry) {
      const tick = Math.floor((HURRY_MS - (level.ms - t)) / 250)
      if (tick !== g.tick && (tick >= 4 || tick % 2 === 0)) play('game.tick')
      g.tick = tick
    }
    show({ phase: 'gioco', t: settled, warning: warningsAt(level, t), hurry, shut: false })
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
  }, [openedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const snip = (socket: number) => {
    advance()
    const g = game.current
    const level = levels[g.n]!
    const t = Date.now() - g.start
    if (g.over || g.cutAt !== null || t < 0 || t > level.ms || socket >= level.parts.length) return
    const cut: Cut = [socket, Math.round(t)]
    g.cuts = [...g.cuts, cut]
    sender.latest.current = { cuts: g.cuts }
    play('wires.snip', { pan: ((socket + 0.5) / level.parts.length) * 1.2 - 0.6 })
    if (!isRight(level, cut)) return finish('scoppio', socket, settledAt(level, t))
    g.cutAt = g.start + cut[1]
    play('wires.off', { n: g.cuts.length % 8 })
    show({ phase: 'tagliato', socket, saved: level.ms - cut[1], warning: '', hurry: false })
  }
  const snipRef = useRef(snip)
  snipRef.current = snip
  // Da tastiera: i numeri sono le prese, da sinistra.
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      const key = Number(event.key)
      if (!event.repeat && key >= 1 && key <= 6) snipRef.current(key - 1)
    }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [])

  const { n, phase, t, warning, hurry, shut, socket, saved } = look
  const level = levels[n]!
  const wanted = level.parts[level.target]!
  const warnings = useMemo(() => [...warning].map((c) => c === 'x'), [warning])
  const boom = phase === 'scoppio'
  const right = boom ? answerAt(level, t) : null
  return (
    <div className={css.play}>
      <NightFair
        fill
        sign={
          <span className={css.order}>
            {boom ? (
              'Era questo il filo!'
            ) : (
              <>
                <PartIcon part={wanted} size={30} />
                <span>
                  Spegni <b>{PART_NAMES[wanted]}</b>
                </span>
              </>
            )}
          </span>
        }
      >
        <div className={css.machine} data-sound="none">
          <div className={css.head}>
            <span className={hurry ? `${css.bomb} ${css.scared}` : css.bomb}>
              <Bomb scared={hurry || boom} />
            </span>
            <div className={css.fuse} ref={fuse} role="img" aria-label="La miccia che brucia">
              <i className={css.rope} />
              {!boom && <i className={css.spark} />}
            </div>
            <span className={css.level}>
              Livello <b>{n + 1}</b>
            </span>
          </div>
          <div className={css.screen} ref={ref}>
            {width > 0 && (
              <Panel
                level={level}
                width={width}
                height={height}
                t={t}
                warning={warnings}
                cut={socket}
                off={phase === 'tagliato'}
                solved={boom}
                label={`Il quadro dei fili: spegni ${PART_NAMES[wanted]}`}
              />
            )}
            <div className={shut ? `${css.shutter} ${css.shut}` : css.shutter} aria-hidden="true" />
          </div>
          <div
            className={n === 0 && phase === 'gioco' ? `${css.sockets} ${css.inviting}` : css.sockets}
            style={{ gridTemplateColumns: `repeat(${level.parts.length}, 1fr)` }}
          >
            {level.parts.map((_, i) => (
              <button
                key={i}
                type="button"
                className={[css.socket, socket === i && (boom ? css.wrong : css.cut), right === i && css.right].filter(Boolean).join(' ')}
                aria-label={`Taglia il filo ${i + 1}`}
                onPointerDown={(event) => {
                  event.preventDefault()
                  snip(i)
                }}
                onClick={(event) => event.detail === 0 && snip(i)}
              >
                <span>
                  <Scissors size={24} strokeWidth={2.6} aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
          {phase === 'tagliato' && (
            <p key={n} className={css.saved}>
              +{secondsText(saved)}
            </p>
          )}
          {boom && <Burst />}
          {boom && <p className={css.boom}>{socket === null ? 'Tempo!' : 'Bum!'}</p>}
          {phase === 'finito' && <p className={css.boom}>Tutto spento!</p>}
        </div>
        <FormError message={error} />
      </NightFair>
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

function statsOf(data: WiresData, move: WiresMove | null) {
  const cuts = move?.cuts ?? []
  const { passed, saved, used } = replay(data, { cuts }) ?? { passed: 0, saved: 0, used: 0 }
  const wrong = cuts[passed] ?? null
  const n = Math.min(passed, data.levels.length - 1)
  const level = data.levels[n]!
  return {
    passed,
    saved,
    mean: passed ? used / passed : 0,
    /** Il quadro dove è finita: il filo sbagliato, o nessuno se è finita la miccia. */
    last: { n, level, t: wrong ? settledAt(level, wrong[1]) : settledAt(level, level.ms), socket: wrong?.[0] ?? null },
    why: passed === data.levels.length ? 'Tutto spento!' : wrong ? 'Filo sbagliato' : 'Miccia finita',
  }
}
type Stats = ReturnType<typeof statsOf>

const Final = ({ stats: { last }, width, height, name }: { stats: Stats; width: number; height: number; name: string }) => (
  <div className={css.final}>
    <Panel level={last.level} width={width} height={height} t={last.t} cut={last.socket} solved label={name} />
  </div>
)

const Numbers = ({ stats }: { stats: Stats }) => (
  <dl className={css.stats}>
    <div>
      <dt>Risparmiati</dt>
      <dd>{secondsText(stats.saved)}</dd>
    </div>
    <div>
      <dt>Per ogni filo</dt>
      <dd>{stats.passed ? secondsText(stats.mean) : '–'}</dd>
    </div>
  </dl>
)

function Reveal({ done }: RoundRevealProps<WiresData, WiresMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  const wanted = PART_NAMES[stats.last.level.parts[stats.last.level.target]!]
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>{stats.why}</p>
      <p className={card.big}>{levelsText(stats.passed)}</p>
      <div className={css.summary}>
        <Final stats={stats} width={132} height={180} name={`Il filo giusto per spegnere ${wanted}`} />
        <div>
          <Numbers stats={stats} />
          <p className={card.soft}>In bianco il filo giusto</p>
        </div>
      </div>
    </div>
  )
}

const wiresRounds: RoundGame<WiresData, WiresMove> = {
  bare: true,
  stepLabel: () => 'Macchina',
  stepDetail: ({ view, move }) => levelsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(wiresRounds)

const Practice = makePractice<WiresData, WiresData, WiresMove>(wiresRounds, {
  generate: () => generateWiresData(),
  view: (data) => data,
  limitsMs: (data) => [wiresLimitMs(data)],
  outcome: ([done]) => levelsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con altri fili',
  firstLevel: ({ levels }) => ({ levels: levels.slice(0, 4) }),
})

// ---------------------------------------------------------------- Lo schemino

const lesson = (rows: Level['rows'], colors: number[]): Level => ({
  parts: ['ventola', 'stella', 'robot'],
  target: 0,
  rows,
  colors,
  ms: 5_000,
})
const LESSONS: { text: string; level: Level; solved?: boolean }[] = [
  { text: 'Segui il filo', level: lesson([{ swaps: [[0, 1]] }, { swaps: [[1, 2]] }], [0, 0, 2]), solved: true },
  { text: 'Guarda il colore', level: lesson([{ swaps: [[0, 1]] }, { swaps: [[1, 2]], cover: [1, 2, 0] }], [1, 2, 0]) },
  {
    text: 'Fili scambiati',
    level: lesson([{ swaps: [[1, 2]] }, { swaps: [], lever: { at: 0, crossed: true, every: 0 } }], [0, 3, 0, 3, 0]),
  },
]
const Guide = () => (
  <figure className={card.guide}>
    <ol className={card.guideSteps}>
      {LESSONS.map(({ text, level, solved }) => (
        <li key={text}>
          <div className={css.guide}>
            <Panel level={level} width={90} height={112} solved={solved} label={text} />
          </div>
          <span>{text}</span>
        </li>
      ))}
    </ol>
  </figure>
)

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<WiresMove>

function Comparison({ results }: { results: VisibleResults<WiresData, WiresMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="Dove è scoppiata">
        <h3>Dove è scoppiata</h3>
        <div className={css.side}>
          {shown.map((entry) => {
            const mine = stats.get(entry.player.id)!
            return (
              <figure key={entry.player.id}>
                <Final stats={mine} width={116} height={170} name={`L’ultimo quadro di ${nameOf(entry)}`} />
                <figcaption>
                  <Who color={colorOf(entry)} name={nameOf(entry)} />
                  <span>
                    Livello {mine.last.n + 1}: {mine.why.toLowerCase()}
                  </span>
                </figcaption>
                <Numbers stats={mine} />
              </figure>
            )
          })}
        </div>
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'livello' : 'livelli' })}
        detail={(entry: Entry) => `${secondsText(stats.get(entry.player.id)?.saved ?? 0)} risparmiati`}
      />
    </>
  )
}

export const wiresClient: ClientGame<WiresData, WiresMove, WiresData, WiresMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: levelsText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di livelli vince chi ha risparmiato più tempo.',
}
