import { useEffect, useRef, useState, type ReactNode } from 'react'
import { flashAt, hitsOf, longestRun, watchMs, type LightsRound } from '../../../../shared/lights.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { RoundClock } from '../RoundClock.tsx'
import { LightsBoard } from './LightsBoard.tsx'
import styles from './LightsGame.module.css'
import { Strip } from './Strip.tsx'

/** Una sequenza finita: i tocchi mandati, o null se il tempo è finito senza che arrivasse niente. */
export type DoneRound = { round: LightsRound; taps: number[] | null }
/** La sequenza in gioco e quando finisce il suo tempo (in ora del telefono). */
export type CurrentRound = { round: LightsRound; limitMs: number; endsAt: number }

/** Quante luci ha riacceso una sequenza. */
export const lightsOf = ({ round, taps }: DoneRound) => hitsOf(round.sequence, taps ?? []).filter(Boolean).length
export const lightsText = (n: number, of?: number) => `${n} ${n === 1 ? 'luce' : 'luci'}${of === undefined ? '' : ` su ${of}`}`

type Props = {
  total: number
  done: DoneRound[]
  current: CurrentRound | null
  onNext: () => void
  onMove: (taps: number[] | null) => void
  pending?: boolean
  error?: string
  /** Partita persa per abbandono: il tempo era finito senza che arrivasse niente. */
  forfeit?: boolean
  /** Cosa mostrare quando la partita è finita. */
  end: ReactNode
}

/**
 * Una sequenza alla volta: prima i lampi, poi si toccano le facce nello stesso ordine, con il tempo.
 * Allo zero valgono i tocchi fatti fino a lì. Le sequenze dopo arrivano solo quando tocca a loro.
 */
export function LightsGame({ total, done, current, onNext, onMove, pending = false, error, forfeit = false, end }: Props) {
  const index = current ? done.length : Math.max(0, done.length - 1)
  const finished = forfeit || (!current && done.length === total)

  return (
    <div className={styles.game}>
      <ol className={styles.steps} style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }} aria-label="Le sequenze, dalla più corta">
        {Array.from({ length: total }, (_, i) => {
          const past = done[i]
          return (
            <li
              key={i}
              className={i === index && !finished ? styles.now : past ? styles.done : undefined}
              aria-current={i === index ? 'step' : undefined}
            >
              <span>Sequenza {i + 1}</span>
              {past && <span className={styles.stepScore}>{lightsText(lightsOf(past), past.round.flashes)}</span>}
            </li>
          )
        })}
      </ol>

      {forfeit ? (
        <p className={styles.lost} role="alert">
          Il tempo è finito senza risposta: la sfida è persa.
        </p>
      ) : current ? (
        <Playing key={index} current={current} pending={pending} error={error} onMove={onMove} />
      ) : (
        done[index] && <Revealed done={done[index]} />
      )}

      {finished
        ? end
        : !current && (
            <Button onClick={onNext} disabled={pending}>
              Prossima sequenza
            </Button>
          )}
      {!current && <FormError message={error} />}
    </div>
  )
}

type Phase = 'watch' | 'answer'

/** Dopo l'ultimo tocco si resta un attimo sull'insegna, per vedere la faccia che si accende. */
const LAST_TAP_PAUSE_MS = 700

/** I lampi e poi i tocchi. Se si ricarica a metà, i lampi già passati non si rivedono. */
function Playing({
  current,
  pending,
  error,
  onMove,
}: {
  current: CurrentRound
  pending: boolean
  error?: string
  onMove: (taps: number[] | null) => void
}) {
  const { round, limitMs, endsAt } = current
  const startedAt = endsAt - limitMs
  const [phase, setPhase] = useState<Phase>(() => (Date.now() >= startedAt + watchMs(round) ? 'answer' : 'watch'))
  const [flash, setFlash] = useState<{ face: number; n: number } | null>(null)
  const [taps, setTaps] = useState<number[]>([])
  const [pressed, setPressed] = useState<number | null>(null)
  // Allo zero si mandano i tocchi che ci sono: servono gli ultimi, non quelli di quando è partito il conto.
  const latest = useRef<number[]>([])
  latest.current = taps
  const sent = useRef(false)
  const send = (move: number[]) => {
    if (sent.current) return
    sent.current = true
    onMove(move)
  }
  const sendRef = useRef(send)
  sendRef.current = send
  // Se l'invio non è andato, si può riprovare.
  useEffect(() => {
    if (error) sent.current = false
  }, [error])

  // I lampi, agli orari decisi dall'inizio del turno: quelli già passati si saltano.
  useEffect(() => {
    const timers: ReturnType<typeof setTimeout>[] = []
    const at = (time: number, run: () => void) => timers.push(setTimeout(run, Math.max(0, time - Date.now())))
    round.sequence.forEach((face, i) => {
      const on = startedAt + flashAt(round, i)
      if (on < Date.now()) return
      at(on, () => setFlash({ face, n: i + 1 }))
      at(on + round.flashMs, () => setFlash(null))
    })
    at(startedAt + watchMs(round), () => setPhase('answer'))
    at(endsAt, () => sendRef.current(latest.current))
    return () => timers.forEach(clearTimeout)
  }, [round, startedAt, endsAt])

  const complete = taps.length === round.sequence.length

  // Il tocco accende la faccia per un attimo, così si vede cosa si è toccato (l'ultimo resta acceso fino all'invio).
  useEffect(() => {
    if (pressed === null || complete) return
    const timer = setTimeout(() => setPressed(null), 180)
    return () => clearTimeout(timer)
  }, [pressed, taps.length, complete])

  const answering = phase === 'answer' && !pending && !sent.current && !complete
  const tap = (face: number) => {
    if (!answering) return
    const next = [...taps, face]
    setTaps(next)
    setPressed(face)
    // Il timer non si annulla: la mossa deve partire comunque, se no il turno scade.
    if (next.length === round.sequence.length) setTimeout(() => sendRef.current(next), LAST_TAP_PAUSE_MS)
  }

  return (
    <>
      <RoundClock endsAt={endsAt} limitMs={round.answerMs} />
      <LightsBoard
        lit={phase === 'watch' ? (flash?.face ?? null) : pressed}
        onTap={phase === 'answer' ? tap : undefined}
        label={phase === 'watch' ? 'Le facce del tendone: guarda i lampi' : 'Le facce del tendone: toccale nello stesso ordine'}
      />
      <p className={styles.hint} role="status">
        {phase === 'watch'
          ? flash
            ? `Lampo ${flash.n} di ${round.flashes}`
            : 'Guarda bene…'
          : complete
            ? 'Fatto!'
            : `Tocca a te: ${taps.length} di ${round.flashes}`}
      </p>
      <ol className={styles.dots} aria-hidden="true">
        {round.sequence.map((_, i) => (
          <li key={i} className={i < taps.length ? styles.tapped : undefined} />
        ))}
      </ol>
      <FormError message={error} />
    </>
  )
}

function Revealed({ done }: { done: DoneRound }) {
  const { round, taps } = done
  const hits = hitsOf(round.sequence, taps ?? [])
  const lights = hits.filter(Boolean).length
  const late = (taps?.length ?? 0) < round.sequence.length
  return (
    <div className={styles.result} role="status">
      <p className={styles.resultTitle}>{lights === round.flashes ? 'Tutte accese!' : late ? 'Tempo scaduto' : 'Ecco com’era'}</p>
      <p>
        <span className={styles.big}>{lightsText(lights)}</span> <span className={styles.soft}>su {round.flashes}</span>
      </p>
      <Strip sequence={round.sequence} rows={[{ id: 'me', label: 'Tu', taps: taps ?? [] }]} />
      {lights > 0 && lights < round.flashes && <p className={styles.soft}>Serie più lunga: {longestRun(hits)} di fila</p>}
    </div>
  )
}
