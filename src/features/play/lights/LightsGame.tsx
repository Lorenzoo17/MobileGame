import { useEffect, useRef, useState, type ReactNode } from 'react'
import { cleared, flashAt, rightInARow, watchMs, type LightsRound } from '../../../../shared/lights.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { RoundClock } from '../RoundClock.tsx'
import { NightFair } from '../fair/NightFair.tsx'
import { LightsBoard } from './LightsBoard.tsx'
import styles from './LightsGame.module.css'
import { Strip } from './Strip.tsx'

/** Una sequenza finita: i tocchi mandati, o null se il tempo è finito senza che arrivasse niente. */
export type DoneRound = { round: LightsRound; taps: number[] | null }
/** La sequenza in gioco e quando finisce il suo tempo (in ora del telefono). */
export type CurrentRound = { round: LightsRound; limitMs: number; endsAt: number }

/** Quante luci ha riacceso una sequenza: i tocchi giusti di fila, fino al primo sbagliato. */
export const lightsOf = ({ round, taps }: DoneRound) => rightInARow(round.sequence, taps)
/** La sequenza ha chiuso la partita: un tocco sbagliato, o il tempo finito prima dell'ultimo. */
export const failed = ({ round, taps }: DoneRound) => !cleared(round.sequence, taps)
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
  /** La partita è chiusa (lo dice il server). */
  ended?: boolean
  /** Cosa mostrare quando la partita è finita. */
  end: ReactNode
}

/**
 * Una sequenza alla volta, senza fine: prima i lampi, poi si toccano le facce nello stesso ordine, con il tempo.
 * Al primo tocco sbagliato, o allo zero, la partita finisce. Le sequenze dopo arrivano solo quando tocca a loro.
 */
export function LightsGame({ total, done, current, onNext, onMove, pending = false, error, forfeit = false, ended = false, end }: Props) {
  const index = current ? done.length : Math.max(0, done.length - 1)
  const last = done.at(-1)
  const finished = forfeit || ended || (!current && (done.length === total || (!!last && failed(last))))
  const lights = done.reduce((sum, d) => sum + lightsOf(d), 0)

  return (
    <div className={styles.game}>
      <p className={styles.level}>
        <span>Livello {index + 1}</span>
        <span className={styles.levelScore}>{lightsText(lights)}</span>
      </p>

      {forfeit ? (
        <p className={styles.lost} role="alert">
          Il tempo è finito senza risposta: questo tentativo è perso.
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
              Prossimo livello
            </Button>
          )}
      {!current && <FormError message={error} />}
    </div>
  )
}

type Phase = 'watch' | 'answer'

/** Dopo l'ultimo tocco si resta un attimo sull'insegna, per vedere la faccia che si accende. */
const LAST_TAP_PAUSE_MS = 700
/** Quanto è alta la base del banco in fondo, in unità della fiera (100 = larghezza dello schermo): come .base. */
const COUNTER_BASE = 10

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
  /** Finita da sola, prima dello zero. */
  const settled = useRef(false)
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
      at(on, () => {
        setFlash({ face, n: i + 1 })
        play('lights.face', { n: face })
      })
      at(on + round.flashMs, () => setFlash(null))
    })
    at(startedAt + watchMs(round), () => setPhase('answer'))
    at(endsAt, () => {
      if (!settled.current) play('game.over')
      sendRef.current(latest.current)
    })
    return () => timers.forEach(clearTimeout)
  }, [round, startedAt, endsAt])

  // Finita con l'ultimo lampo ripetuto, o al primo tocco sbagliato.
  const wrong = rightInARow(round.sequence, taps) < taps.length
  const complete = taps.length === round.sequence.length || wrong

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
    const slip = rightInARow(round.sequence, next) < next.length
    if (slip) {
      play('lights.wrong')
      play('game.over', { after: 450 })
    } else play('lights.face', { n: face })
    if (next.length === round.sequence.length || slip) {
      settled.current = true
      if (!slip) play('game.win', { after: 350 })
      setTimeout(() => sendRef.current(next), LAST_TAP_PAUSE_MS)
    }
  }

  // Il cartello appeso al tendone dice cosa fare, con un pallino per ogni lampo da ripetere.
  const sign = (
    <>
      <span className={styles.call}>{phase === 'watch' ? 'Guarda bene!' : wrong ? 'Sbagliato!' : complete ? 'Fatto!' : 'Tocca a te!'}</span>
      <span className="sr-only">
        {phase === 'watch' ? (flash ? `Lampo ${flash.n} di ${round.flashes}` : '') : `${taps.length} di ${round.flashes}`}
      </span>
      <ol className={styles.dots} aria-hidden="true">
        {round.sequence.map((_, i) => (
          <li key={i} className={i < taps.length ? styles.tapped : undefined} />
        ))}
      </ol>
      <FormError message={error} />
    </>
  )

  return (
    <>
      <RoundClock endsAt={endsAt} limitMs={round.answerMs} over={complete} />
      <NightFair sign={sign} groundInset={4} floor={COUNTER_BASE}>
        <div className={styles.counter}>
          <LightsBoard
            lit={phase === 'watch' ? (flash?.face ?? null) : pressed}
            onTap={phase === 'answer' ? tap : undefined}
            label={phase === 'watch' ? 'Le facce del tendone: guarda i lampi' : 'Le facce del tendone: toccale nello stesso ordine'}
            stage
          />
          {/* La base del banco, fino in fondo allo schermo; fra lei e la pulsantiera si vedono le tende lontane. */}
          <div className={styles.base} aria-hidden="true" />
        </div>
      </NightFair>
    </>
  )
}

function Revealed({ done }: { done: DoneRound }) {
  const { round, taps } = done
  const lights = lightsOf(done)
  const late = (taps?.length ?? 0) <= lights && lights < round.flashes
  return (
    <div className={styles.result} role="status">
      <p className={styles.resultTitle}>
        {lights === round.flashes ? 'Tutte accese!' : late ? 'Tempo scaduto' : `Sbagliato al lampo ${lights + 1}`}
      </p>
      <p>
        <span className={styles.big}>{lightsText(lights)}</span> <span className={styles.soft}>su {round.flashes}</span>
      </p>
      <Strip sequence={round.sequence} rows={[{ id: 'me', label: 'Tu', taps: taps ?? [] }]} />
    </div>
  )
}
