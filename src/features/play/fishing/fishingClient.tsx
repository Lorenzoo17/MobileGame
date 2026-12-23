import { Hand } from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  BUSY_MS,
  CASTS,
  countFishing,
  DROP_MS,
  FISHING_LIMIT_MS,
  FLIP_MS,
  fishingAccuracy,
  generateFishingData,
  haulsOf,
  isJunk,
  PLAY_MS,
  REACH_X,
  totalOf,
  type FishingData,
  type FishingMove,
  type Haul,
} from '../../../../shared/fishing.ts'
import { play } from '../../../audio/engine.ts'
import { FormError } from '../../../components/FormError.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import card from '../rounds/card.module.css'
import { RoundClock } from '../RoundClock.tsx'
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
import css from './fishingClient.module.css'
import { PRIZE_NAMES, WATER } from './look.ts'
import { MagnetArt, PrizeArt, PrizeIcon } from './PrizeIcon.tsx'
import type { Live, Project } from './TubScene.tsx'

const loadScene = () => import('./TubScene.tsx')
const TubScene = lazy(loadScene)

/** Finita la partita si resta un attimo a guardare il totale. */
const END_PAUSE_MS = 1_300
const NO_MOVE: FishingMove = { casts: [] }
/** Il dito fa meno strada del magnete: si arriva ai bordi senza stendere la mano. */
const GEAR = 1.25
/** A che altezza compare quanto si è pescato: sopra il ponte, dove non copre l'acqua. */
const ABOVE = 5.6

const pointsText = (n: number) => `${n} ${n === 1 ? 'punto' : 'punti'}`
const scoreOf = (data: FishingData, move: FishingMove | null) => countFishing(data, move ?? NO_MOVE)?.score ?? 0
const signed = (n: number) => (n < 0 ? `−${-n}` : `+${n}`)

/** Che cosa si legge quando il magnete tocca l'acqua. */
function verdict({ caught, points }: Haul) {
  if (!caught.length) return { text: 'A vuoto', tone: 'empty' }
  if (points < 0) return { text: signed(points), tone: 'junk' }
  return { text: caught.some((c) => c.centred) ? `Centro! ${signed(points)}` : signed(points), tone: 'good' }
}

function splash({ caught }: Haul) {
  play('fishing.splash', { after: DROP_MS })
  const best = caught.filter((c) => !isJunk(c.kind)).sort((a, b) => b.points - a.points)[0]
  if (best) play(best.centred ? 'fishing.centre' : 'fishing.catch', { n: best.points / 10, after: DROP_MS + 60 })
  if (caught.some((c) => isJunk(c.kind))) play('fishing.junk', { after: DROP_MS + (best ? 260 : 60) })
}

/** Si trascina dovunque sullo schermo; quando si alza il dito il magnete scende. */
function Play({ current, error, onMove }: RoundPlayProps<FishingData, FishingMove>) {
  const data = current.view
  const startedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<FishingMove>(onMove, current.endsAt, error)
  const [hauls, setHauls] = useState<Haul[]>([])
  /** Quanti lanci hanno già toccato l'acqua: fino ad allora il risultato non si dice. */
  const [landed, setLanded] = useState(0)
  const [over, setOver] = useState(false)
  const [touched, setTouched] = useState(false)
  /** Quante correnti hanno già cambiato verso, e se ne sta cambiando una adesso. */
  const [turning, setTurning] = useState(false)
  const turned = useRef(0)
  const live = useRef<Live>({ t: 0, x: 0, holding: false, hauls: [] })
  const project = useRef<Project | null>(null)
  const drag = useRef<{ id: number; from: number; x: number } | null>(null)
  const finished = useRef(false)

  const timeNow = () => Math.max(0, Date.now() - startedAt)
  const ready = (t: number) => {
    const { hauls: done } = live.current
    return done.length < CASTS && t <= PLAY_MS && t >= (done.at(-1)?.at ?? -BUSY_MS) + BUSY_MS
  }

  const tick = () => {
    const t = timeNow()
    live.current.t = t
    const { hauls: done } = live.current
    setLanded(done.filter((h) => t >= h.at + DROP_MS).length)
    const flips = data.currents.flatMap((c) => c.flips)
    setTurning(flips.some((f) => t >= f && t < f + FLIP_MS))
    const changed = flips.filter((f) => t >= f).length
    if (changed > turned.current) play('fishing.turn')
    turned.current = changed
    // Il dito è già giù mentre il magnete risale: appena è pronto riparte da dov'è.
    const free = (done.at(-1)?.at ?? -BUSY_MS) + BUSY_MS <= t
    if (finished.current || !free || (done.length < CASTS && t <= PLAY_MS)) return
    finished.current = true
    live.current.holding = false
    setOver(true)
    play(fishingAccuracy(totalOf(done)) >= 45 ? 'game.win' : 'game.over')
    sender.sendAfter(sender.latest.current, END_PAUSE_MS)
  }
  const tickRef = useRef(tick)
  tickRef.current = tick
  useEffect(() => {
    sender.latest.current ??= NO_MOVE
    let id = requestAnimationFrame(function loop() {
      tickRef.current()
      if (!finished.current) id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [data, startedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const down = (event: PointerEvent) => {
    if (drag.current || finished.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { id: event.pointerId, from: event.clientX, x: live.current.x }
    live.current.holding = true
    setTouched(true)
  }
  const slide = (event: PointerEvent) => {
    const held = drag.current
    if (held?.id !== event.pointerId) return
    if (!ready(timeNow())) {
      // Il magnete è occupato: quando torna su si riparte da qui.
      drag.current = { ...held, from: event.clientX, x: live.current.x }
      return
    }
    const scale = project.current ? project.current(1, 0, 0)[0] - project.current(0, 0, 0)[0] : 45
    const x = held.x + ((event.clientX - held.from) / scale) * GEAR
    live.current.x = Math.max(-REACH_X, Math.min(REACH_X, x))
    // Arrivati al bordo, tornando indietro ci si muove subito.
    if (x !== live.current.x) drag.current = { ...held, from: event.clientX, x: live.current.x }
  }
  const up = (event: PointerEvent) => {
    if (drag.current?.id !== event.pointerId) return
    slide(event)
    drag.current = null
    live.current.holding = false
    const at = Math.round(timeNow())
    if (finished.current || !ready(at)) return
    const casts = [...(sender.latest.current ?? NO_MOVE).casts, [at, Math.round(live.current.x * 1000)] as [number, number]]
    const next = haulsOf(data, { casts })
    if (!next) return
    sender.latest.current = { casts }
    live.current.x = next.at(-1)!.x / 1000
    live.current.hauls = next
    setHauls(next)
    play('fishing.drop')
    splash(next.at(-1)!)
  }
  const cancel = () => {
    drag.current = null
    live.current.holding = false
  }

  const seen = hauls.slice(0, landed)
  const last = seen.at(-1)
  const said = last && verdict(last)
  const spot = last && project.current?.(last.x / 1000, ABOVE, 0)
  const used = hauls.length
  return (
    <div
      className={css.play}
      data-sound="none"
      onPointerDown={down}
      onPointerMove={slide}
      onPointerUp={up}
      onPointerCancel={cancel}
      onContextMenu={(e) => e.preventDefault()}
    >
      <Suspense fallback={null}>
        <TubScene data={data} live={live} project={project} />
      </Suspense>
      {said && spot && (
        <p
          key={landed}
          className={`${css.said} ${css[said.tone]}`}
          style={{ left: `clamp(84px, ${spot[0]}px, 100% - 84px)`, top: spot[1] }}
        >
          {said.text}
        </p>
      )}
      <div className={css.top}>
        <div className={css.sign}>
          <p>
            <b className={css.count}>{totalOf(seen)}</b> punti
          </p>
          <RoundClock endsAt={startedAt + PLAY_MS} limitMs={PLAY_MS} over={over || used >= CASTS} />
        </div>
        <p className={css.left} role="img" aria-label={`${CASTS - used} pescate rimaste`}>
          {Array.from({ length: CASTS }, (_, i) => (
            <svg key={i} viewBox="-.8 -1.5 1.6 1.6" width={20} height={20} className={i < used ? css.used : undefined}>
              <MagnetArt />
            </svg>
          ))}
        </p>
        <FormError message={error} />
      </div>
      {turning && !over && <p className={css.turn}>Cambia la corrente!</p>}
      {!turning && !over && (
        <p className={touched ? `${css.hint} ${css.gone}` : css.hint} aria-hidden="true">
          <Hand size={24} strokeWidth={2.4} /> Trascina e rilascia
        </p>
      )}
      {over && <p className={css.end}>{used >= CASTS ? 'Pescate finite!' : 'Tempo!'}</p>}
    </div>
  )
}

// ---------------------------------------------------------------- Com'è andata

type Stats = { hauls: Haul[]; centred: number; empty: number; junk: number }
function statsOf(data: FishingData, move: FishingMove | null): Stats {
  const hauls = haulsOf(data, move ?? NO_MOVE) ?? []
  const caught = hauls.flatMap((h) => h.caught)
  return {
    hauls,
    centred: caught.filter((c) => c.centred).length,
    empty: hauls.filter((h) => !h.caught.length).length,
    junk: caught.filter((c) => isJunk(c.kind)).length,
  }
}
const centredText = (n: number) => `${n} ${n === 1 ? 'preso' : 'presi'} al centro`

/** Che cosa si è tirato su a ogni lancio, in fila. */
const Net = ({ hauls }: { hauls: readonly Haul[] }) => (
  <ol className={css.net}>
    {Array.from({ length: CASTS }, (_, i) => {
      const haul = hauls[i]
      const text = !haul
        ? 'non usata'
        : haul.caught.map((c) => PRIZE_NAMES[c.kind].one + (c.centred ? ' al centro' : '')).join(' e ') || 'a vuoto'
      return (
        <li key={i} className={haul?.caught.some((c) => c.centred) ? css.centred : undefined} aria-label={`Pescata ${i + 1}: ${text}`}>
          <span className={css.catch}>
            {haul?.caught.slice(0, 2).map((c) => (
              <PrizeIcon key={c.n} kind={c.kind} size={haul.caught.length > 1 ? 21 : 30} />
            ))}
          </span>
          <b className={haul && haul.points < 0 ? css.minus : undefined}>{haul?.caught.length ? signed(haul.points) : haul ? '0' : '–'}</b>
        </li>
      )
    })}
  </ol>
)

function Reveal({ done }: RoundRevealProps<FishingData, FishingMove>) {
  const stats = useMemo(() => statsOf(done.view, done.move), [done])
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <p className={card.title}>Quello che hai pescato</p>
      <p className={card.big}>{pointsText(totalOf(stats.hauls))}</p>
      <Net hauls={stats.hauls} />
      <p className={card.soft}>
        {centredText(stats.centred)} · {stats.empty} a vuoto
      </p>
    </div>
  )
}

const fishingRounds: RoundGame<FishingData, FishingMove> = {
  bare: true,
  stepLabel: () => 'Pesca',
  stepDetail: ({ view, move }) => pointsText(scoreOf(view, move)),
  Play,
  Reveal,
  nextLabel: 'Avanti',
}

const Timed = makeTimed(fishingRounds)

const Practice = makePractice<FishingData, FishingData, FishingMove>(fishingRounds, {
  generate: () => generateFishingData(),
  view: (data) => data,
  limitsMs: () => [FISHING_LIMIT_MS],
  outcome: ([done]) => pointsText(done ? scoreOf(done.view, done.move) : 0),
  retryLabel: 'Riprova con un’altra vasca',
})

// ---------------------------------------------------------------- Lo schemino

const ink = { stroke: '#1d1445', strokeWidth: 0.1, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
const LESSONS = [
  {
    text: 'Trascina e rilascia',
    art: (
      <>
        <path d="M0-3V-1.5" {...ink} />
        <g transform="translate(0 -.4)">
          <MagnetArt />
        </g>
        <path
          d="M-1.1-1H-1.9M-1.6-1.35-1.95-1-1.6-.65M1.1-1H1.9M1.6-1.35 1.95-1 1.6-.65"
          fill="none"
          {...ink}
          stroke="#ffffff"
          strokeWidth={0.2}
        />
        <path d="M0 .1V1M-.35 .7 0 1.05 .35 .7" fill="none" {...ink} stroke="#ffffff" strokeWidth={0.2} />
      </>
    ),
  },
  {
    text: 'Al centro vale doppio',
    art: (
      <>
        <g transform="translate(0 .5) scale(.95)">
          <PrizeArt kind="corona" />
        </g>
        <path d="M0-3V-1.5" {...ink} />
        <g transform="translate(0 -.35)">
          <MagnetArt />
        </g>
        <text
          x={1.35}
          y={1.75}
          textAnchor="middle"
          fontSize={0.95}
          fontWeight={900}
          fill="#ffffff"
          {...ink}
          paintOrder="stroke"
          strokeWidth={0.28}
        >
          ×2
        </text>
      </>
    ),
  },
  {
    text: 'Gli scarti tolgono',
    art: (
      <>
        <g transform="translate(.25 .55) scale(.95)">
          <PrizeArt kind="stivale" />
        </g>
        <path d="M0-3V-1.5" {...ink} />
        <g transform="translate(0 -.35)">
          <MagnetArt />
        </g>
        <text
          x={-1}
          y={1.75}
          textAnchor="middle"
          fontSize={0.95}
          fontWeight={900}
          fill="#ffffff"
          {...ink}
          paintOrder="stroke"
          strokeWidth={0.28}
        >
          −15
        </text>
      </>
    ),
  },
]
function Guide() {
  // Mentre si leggono le regole si prepara la scena: quando si comincia è già pronta.
  useEffect(() => void loadScene(), [])
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        {LESSONS.map(({ text, art }) => (
          <li key={text}>
            <div className={css.guide}>
              <svg viewBox="-2.2 -2.2 4.4 4.4" role="img" aria-label={text}>
                <rect x={-2.2} y={-2.2} width={4.4} height={4.4} fill={WATER} />
                <path d="M-2.2 1.2Q-1.1 .9 0 1.2T2.2 1.2V2.2H-2.2z" fill="#ffffff" opacity={0.18} />
                {art}
              </svg>
            </div>
            <span>{text}</span>
          </li>
        ))}
      </ol>
    </figure>
  )
}

// ---------------------------------------------------------------- Il confronto

type Entry = ChallengeEntryDto<FishingMove>

function Comparison({ results }: { results: VisibleResults<FishingData, FishingMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  const stats = useMemo(
    () => new Map(entries.flatMap((e): [string, Stats][] => (e.move ? [[e.player.id, statsOf(data, e.move)]] : []))),
    [entries, data],
  )
  return (
    <>
      <section className={card.section} aria-label="Pescata per pescata">
        <h3>Pescata per pescata</h3>
        {shown.map((entry) => (
          <div key={entry.player.id} className={css.mine}>
            <Who color={colorOf(entry)} name={nameOf(entry)} />
            <Net hauls={stats.get(entry.player.id)!.hauls} />
          </div>
        ))}
      </section>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'punto' : 'punti' })}
        detail={(entry: Entry) => centredText(stats.get(entry.player.id)?.centred ?? 0)}
      />
    </>
  )
}

export const fishingClient: ClientGame<FishingData, FishingMove, FishingData, FishingMove> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: pointsText,
  moveName: { one: 'partita', many: 'partite' },
  tiebreakNote: 'A parità di punti vince chi ha preso i premi più vicino al centro.',
}
