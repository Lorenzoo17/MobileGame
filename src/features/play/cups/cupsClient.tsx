import { Pointer, Repeat } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ChallengeEntryDto } from '../../../../shared/api.ts'
import {
  answerStart,
  CUPS_LIMITS_MS,
  finalSlots,
  foundIn,
  generateCupsData,
  LEAD_MS,
  LIFT_MS,
  SHOW_MS,
  swapsStart,
  viewOf,
  type CupsData,
  type CupsMove,
  type CupsView,
  type Slot,
} from '../../../../shared/cups.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import type { ClientGame, VisibleResults } from '../games/types.ts'
import { RoundClock } from '../RoundClock.tsx'
import card from '../rounds/card.module.css'
import {
  EntryList,
  makePractice,
  makeTimed,
  useRivals,
  useRoundSender,
  Who,
  type DoneRound,
  type RoundGame,
  type RoundPlayProps,
  type RoundRevealProps,
} from '../rounds/RoundFlow.tsx'
import { NightFair } from '../fair/NightFair.tsx'
import css from './cupsClient.module.css'
import { CupsScene, Heart, posesAt, SLOT_X, slotBand, Star, type Pose } from './CupsScene.tsx'

/** Dopo l'ultima scelta i cilindri si alzano e si resta un attimo a guardare. */
const REVEAL_PAUSE_MS = 1_600
const PRIZE_NAMES = ['stella', 'cuore']

export const foundText = (n: number, of?: number) => `${n} ${n === 1 ? 'premio' : 'premi'}${of === undefined ? '' : ` su ${of}`}`

/** Un ticchettio per le animazioni. */
function useNow(running = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!running) return
    let frame = requestAnimationFrame(function tick() {
      setNow(Date.now())
      frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [running])
  return now
}

type BoardProps = {
  view: CupsView
  poses: Pose[]
  lift: number
  picks: Slot[]
  /** Dopo aver scelto: le scelte diventano giuste o sbagliate. */
  checked?: boolean
  onPick?: (slot: Slot) => void
  label: string
  /** Solo il tavolo, per la partita a tutto schermo (la fiera è disegnata dietro). */
  bare?: boolean
}

/** Il tavolo con sopra i tre posti toccabili e il segno delle scelte (stella, poi cuore). */
function Board({ view, poses, lift, picks, checked = false, onPick, label, bare = false }: BoardProps) {
  const right = finalSlots(view)
  return (
    <div className={css.board}>
      <CupsScene view={view} poses={poses} lift={lift} label={label} tall={!bare} bare={bare} />
      {([0, 1, 2] as Slot[]).map((slot) => {
        const which = picks.indexOf(slot)
        const ok = which >= 0 && right[which] === slot
        return (
          <button
            key={slot}
            type="button"
            className={css.slot}
            data-sound="none"
            style={{ left: `${SLOT_X[slot]}%`, ...slotBand(bare ? 'bare' : 'tall') }}
            disabled={!onPick || which >= 0}
            aria-label={`Cilindro ${['a sinistra', 'al centro', 'a destra'][slot]}`}
            onPointerDown={(event) => {
              event.preventDefault()
              onPick?.(slot)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                onPick?.(slot)
              }
            }}
          >
            {which >= 0 && (
              <span className={`${css.chip} ${checked ? (ok ? css.ok : css.ko) : ''}`}>
                <svg viewBox="-6 -6 12 12" width={20} height={20} aria-hidden="true">
                  {which === 0 ? <Star x={0} y={0} /> : <Heart x={0} y={0} />}
                </svg>
                <span className={css.sr}>{PRIZE_NAMES[which]}</span>
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

/** I cilindri mostrano i premi, si scambiano, si fermano: si tocca la stella e poi il cuore. */
function Play({ current, pending, error, onMove }: RoundPlayProps<CupsView, Slot[]>) {
  const view = current.view
  const startedAt = current.endsAt - current.limitMs
  const [picks, setPicks] = useState<Slot[]>([])
  const [doneAt, setDoneAt] = useState<number | null>(null)
  const now = useNow()
  const sender = useRoundSender<Slot[]>(onMove, current.endsAt, error)
  const ms = now - startedAt
  const answering = ms >= answerStart(view)
  // Il giro finisce con tutti i premi scelti, o al primo sbagliato: senza fine, lì la partita è finita.
  const complete = picks.length === view.prizes.length || foundIn(view, picks) < picks.length
  const { poses, lift } = posesAt(view, ms)
  const shownLift = doneAt === null ? lift : Math.min(1, (now - doneAt) / LIFT_MS)

  // I suoni dei cilindri, agli orari decisi dall'inizio del giro: quelli già passati si saltano.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    const at = (time: number, run: () => void) => {
      const wait = startedAt + time - Date.now()
      if (wait > -50) timers.push(setTimeout(run, wait))
    }
    at(LEAD_MS, () => play('cups.lift'))
    at(LEAD_MS + SHOW_MS - 60, () => play('cups.lower'))
    view.swaps.forEach(([a, b], k) =>
      at(swapsStart() + k * (view.swapMs + view.gapMs), () => play('cups.swap', { pan: ((a + b) / 2 - 1) * 0.5 })),
    )
    return () => timers.forEach(clearTimeout)
  }, [view, startedAt])

  const choose = (slot: Slot) => {
    if (!answering || complete || sender.sent.current || picks.includes(slot)) return
    const next = [...picks, slot]
    setPicks(next)
    sender.latest.current = next
    const right = foundIn(view, next) === next.length
    play(right ? 'game.right' : 'game.wrong', { n: next.length - 1 })
    if (next.length === view.prizes.length || !right) {
      play(right ? 'game.win' : 'game.over', { after: 500 })
      setDoneAt(Date.now())
      sender.sendAfter(next, REVEAL_PAUSE_MS)
    }
  }

  const two = view.prizes.length === 2
  const found = foundIn(view, picks)
  const hint = complete
    ? found === view.prizes.length
      ? two
        ? 'Trovati tutti e due!'
        : 'Trovata!'
      : found === 0
        ? 'Niente: ecco dov’erano'
        : 'Uno sì, uno no'
    : answering
      ? picks.length === 0
        ? 'Dov’è la stella?'
        : 'E il cuore?'
      : ms < swapsStart()
        ? two
          ? 'Guarda dove sono la stella e il cuore'
          : 'Guarda dov’è la stella'
        : two
          ? 'Segui la stella e il cuore!'
          : 'Segui la stella!'

  return (
    <div className={css.play}>
      <RoundClock endsAt={current.endsAt} limitMs={current.limitMs} over={complete} />
      <NightFair
        groundInset={7}
        reach={22}
        sign={
          <>
            {hint}
            <FormError message={error} />
          </>
        }
      >
        <Board
          view={view}
          poses={poses}
          lift={shownLift}
          picks={picks}
          checked={complete}
          onPick={answering && !complete && !pending ? choose : undefined}
          label="Tre cilindri sul tavolo"
          bare
        />
      </NightFair>
    </div>
  )
}

/** Il giro finito: cilindri alzati, premi in vista, le scelte segnate. */
function Reveal({ done }: RoundRevealProps<CupsView, Slot[]>) {
  const view = done.view
  const picks = done.move ?? []
  const found = foundIn(view, picks)
  const { poses } = posesAt(view, answerStart(view))
  return (
    <div className={`${card.result} ${css.reveal}`} role="status">
      <Board view={view} poses={poses} lift={1} picks={picks} checked label="I cilindri alzati con i premi" />
      <p className={card.title}>
        {done.move === null || picks.length === 0 ? 'Tempo scaduto' : found === view.prizes.length ? 'Tutto giusto!' : 'Ecco dov’erano'}
      </p>
      <p>
        <span className={card.big}>{foundText(found)}</span>{' '}
        <span className={card.soft}>
          {found === 1 ? 'trovato' : 'trovati'} su {view.prizes.length}
        </span>
      </p>
    </div>
  )
}

const cupsRounds: RoundGame<CupsView, Slot[]> = {
  stepLabel: (i) => `Giro ${i + 1}`,
  stepDetail: ({ view, move }) => `${foundIn(view, move)} su ${view.prizes.length}`,
  Play,
  Reveal,
  nextLabel: 'Prossimo giro',
  // Senza fine: la partita finisce al primo premio sbagliato.
  over: ({ view, move }) => foundIn(view, move) < view.prizes.length,
  sofar: (done) => foundText(done.reduce((sum, d) => sum + foundIn(d.view, d.move), 0)),
}

const Timed = makeTimed(cupsRounds)

const Practice = makePractice<CupsData, CupsView, Slot[]>(cupsRounds, {
  generate: () => generateCupsData(),
  view: viewOf,
  limitsMs: () => CUPS_LIMITS_MS,
  outcome: (done: DoneRound<CupsView, Slot[]>[]) => {
    const found = done.reduce((sum, d) => sum + foundIn(d.view, d.move), 0)
    return `Giro ${done.length}: ${foundText(found)}`
  },
  retryLabel: 'Riprova con altri scambi',
})

/** Lo schemino: guarda i premi, segui gli scambi, tocca la stella e poi il cuore. */
const SAMPLE: CupsView = {
  ...viewOf(
    {
      rounds: [
        { prizes: [0], swaps: [] },
        { prizes: [1, 2], swaps: [[0, 1]] },
        { prizes: [0], swaps: [] },
      ],
    },
    1,
  ),
}
const Guide = () => {
  const still = posesAt(SAMPLE, 0).poses
  const middle = posesAt(SAMPLE, swapsStart() + SAMPLE.swapMs * 0.3).poses
  return (
    <figure className={card.guide}>
      <ol className={card.guideSteps}>
        <li>
          <CupsScene view={SAMPLE} poses={still} lift={1} label="I cilindri alzati: sotto ci sono la stella e il cuore" />
          <span>Guarda i premi</span>
        </li>
        <li>
          <div className={css.arrowed}>
            <CupsScene view={SAMPLE} poses={middle} lift={0} label="Due cilindri si scambiano di posto" />
            <Repeat className={css.arrow} size={22} strokeWidth={2.6} aria-hidden="true" />
          </div>
          <span>Seguili</span>
        </li>
        <li>
          <div className={css.arrowed}>
            <CupsScene view={SAMPLE} poses={still} lift={0} label="Si tocca il cilindro della stella" />
            <Pointer className={css.finger} size={24} strokeWidth={2.4} aria-hidden="true" />
          </div>
          <span>Tocca la stella</span>
        </li>
      </ol>
    </figure>
  )
}

/** Un giro rivisto al rallentatore, a metà velocità, fino ai cilindri alzati. */
function Replay({ view }: { view: CupsView }) {
  const [from, setFrom] = useState<number | null>(null)
  const now = useNow(from !== null)
  const end = answerStart(view)
  const ms = from === null ? end : Math.min(end, (now - from) / 2)
  const playing = from !== null && ms < end
  useEffect(() => {
    if (from !== null && !playing) setFrom(null)
  }, [from, playing])
  const { poses, lift } = posesAt(view, ms)
  return (
    <div className={css.replay}>
      <CupsScene view={view} poses={poses} lift={playing ? lift : 1} label="Il giro, con i cilindri alzati alla fine" />
      <Button variant="secondary" onClick={() => setFrom(Date.now())} disabled={playing}>
        {playing ? 'Guarda gli scambi…' : 'Rivedi al rallentatore'}
      </Button>
    </div>
  )
}

type Entry = ChallengeEntryDto<CupsMove>

/** Fino a quale giro è arrivato un giocatore: quello del primo premio sbagliato (o l'ultimo, se li ha fatti tutti). */
const reached = (data: CupsData, move: CupsMove) => {
  const i = data.rounds.findIndex((round, r) => foundIn(round, move.picks[r]) < round.prizes.length)
  return i < 0 ? data.rounds.length : i + 1
}

/** Ogni giro rivisto al rallentatore, con le scelte di ognuno. */
function Comparison({ results }: { results: VisibleResults<CupsData, CupsMove> }) {
  const { entries, data } = results
  const rivals = useRivals(entries)
  const { shown, colorOf, nameOf } = rivals
  return (
    <>
      <div className={card.sections}>
        {data.rounds.slice(0, Math.max(1, ...shown.map((e) => reached(data, e.move!)))).map((_, r) => {
          const view = viewOf(data, r)
          const right = finalSlots(view)
          return (
            <section key={r} className={card.section} aria-label={`Giro ${r + 1}`}>
              <h3>
                Giro {r + 1} · {view.swaps.length} scambi
              </h3>
              <Replay view={view} />
              <ul className={css.picks}>
                {shown.map((entry) => {
                  if (r >= reached(data, entry.move!)) return null
                  const picks = entry.move!.picks[r] ?? []
                  return (
                    <li key={entry.player.id}>
                      <Who color={colorOf(entry)} name={nameOf(entry)} />
                      <span className={css.pickList}>
                        {right.map((slot, i) => (
                          <span key={i} className={picks[i] === slot ? css.ok : css.ko}>
                            {PRIZE_NAMES[i]} {picks[i] === slot ? 'sì' : 'no'}
                          </span>
                        ))}
                      </span>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
      <EntryList
        entries={entries}
        rivals={rivals}
        score={(entry: Entry) => ({ value: String(entry.score), unit: entry.score === 1 ? 'premio' : 'premi' })}
        detail={(entry: Entry) => `fino al giro ${reached(data, entry.move!)}`}
      />
    </>
  )
}

export const cupsClient: ClientGame<CupsData, CupsMove, CupsView, Slot[]> = {
  Timed,
  Practice,
  Guide,
  Comparison,
  describeScore: (score) => foundText(score),
  moveName: { one: 'giro', many: 'giri' },
  tiebreakNote: 'A parità di premi si è pari merito.',
}
