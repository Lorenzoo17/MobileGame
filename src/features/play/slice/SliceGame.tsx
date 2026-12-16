import { useEffect, useRef, useState, type ReactNode } from 'react'
import type { PlayerDto } from '../../../../shared/api.ts'
import {
  CAKE_NAMES,
  divides,
  errorOf,
  isPercent,
  pieceOf,
  portionName,
  targetOf,
  WORST_CUT,
  type Cake,
  type Cut,
} from '../../../../shared/slice.ts'
import { Avatar } from '../../../components/Avatar.tsx'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useCurrentUser } from '../../auth/currentUser.ts'
import { useOpenGroup } from '../../groups/GroupLayout.tsx'
import { CakeBoard } from './CakeBoard.tsx'
import styles from './SliceGame.module.css'

const decimal = new Intl.NumberFormat('it-IT', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
})
/** Decimi di punto percentuale → "2,6". */
export const formatTenths = (tenths: number) => decimal.format(tenths / 10)
export const formatPercent = (value: number) => `${decimal.format(value)}%`
/** Lo scarto di un taglio, in decimi: senza taglio è il massimo. */
export const cutError = (cake: Cake, cut: Cut | null) => (cut ? errorOf(cake, cut) : WORST_CUT)

/** Chi chiede la fetta: gli amici del gruppo, a turno. Da soli, un invitato qualunque. */
function useGuests(): PlayerDto[] {
  const me = useCurrentUser()
  const friends = useOpenGroup().members.filter((m) => m.id !== me.id)
  return friends.length > 0
    ? friends
    : [
        {
          id: 'invitato',
          name: 'L’invitato',
          avatar: { shape: 'fiore', color: 'menta' },
        },
      ]
}

/** Un dolce finito: il taglio confermato, o null se il tempo è scaduto senza taglio. */
export type DoneCake = { cake: Cake; cut: Cut | null }
/** Il dolce in gioco e quando finisce il suo tempo (in ora del telefono). */
export type CurrentCake = { cake: Cake; limitMs: number; endsAt: number }

type Props = {
  total: number
  done: DoneCake[]
  current: CurrentCake | null
  /** Il colore del proprio avatar. */
  color: string
  onNext: () => void
  onMove: (cut: Cut | null) => void
  pending?: boolean
  error?: string
  /** Partita persa per abbandono: il tempo era finito senza che arrivasse niente. */
  forfeit?: boolean
  /** Cosa mostrare quando la partita è finita. */
  end: ReactNode
}

/**
 * Un dolce alla volta, con il tempo: si taglia, si conferma e si scopre la fetta.
 * Allo zero vale il taglio disegnato, se divide il dolce; altrimenti il dolce prende lo scarto massimo.
 * Dei dolci che vengono dopo non si sa niente finché non tocca a loro.
 */
export function SliceGame({ total, done, current, color, onNext, onMove, pending = false, error, forfeit = false, end }: Props) {
  const guests = useGuests()
  const index = current ? done.length : Math.max(0, done.length - 1)
  const shown = current ?? done[index]
  const guest = guests[index % guests.length]!
  const finished = forfeit || (!current && done.length === total)

  return (
    <div className={styles.game}>
      <ol className={styles.steps} aria-label="I dolci, dal più facile">
        {Array.from({ length: total }, (_, i) => {
          const past = done[i]
          return (
            <li
              key={i}
              className={i === index && !finished ? styles.now : past ? styles.done : undefined}
              aria-current={i === index ? 'step' : undefined}
            >
              <span>{past || i === index ? CAKE_NAMES[(past ?? shown)!.cake.kind].name : `Dolce ${i + 1}`}</span>
              {past && <span className={styles.stepError}>scarto {formatTenths(cutError(past.cake, past.cut))}</span>}
            </li>
          )
        })}
      </ol>

      {forfeit ? (
        <p className={styles.lost} role="alert">
          Il tempo è finito senza un taglio: la sfida è persa.
        </p>
      ) : (
        shown && (
          <>
            <Request guest={guest} cake={shown.cake} />
            {current ? (
              <Cutting key={index} current={current} pending={pending} error={error} onMove={onMove} />
            ) : (
              <Revealed key={index} guest={guest} done={done[index]!} color={color} />
            )}
          </>
        )
      )}

      {finished
        ? end
        : !current && (
            <Button onClick={onNext} disabled={pending}>
              Prossimo dolce
            </Button>
          )}
      {!current && <FormError message={error} />}
    </div>
  )
}

/** Il dolce da tagliare, con il tempo che scorre. */
function Cutting({
  current,
  pending,
  error,
  onMove,
}: {
  current: CurrentCake
  pending: boolean
  error?: string
  onMove: (cut: Cut | null) => void
}) {
  const { cake, endsAt } = current
  const [cut, setCut] = useState<Cut | null>(null)
  const valid = cut !== null && divides(cake, cut)
  // Allo zero si manda il taglio che c'è: serve l'ultimo, non quello di quando è partito il conto.
  const latest = useRef<Cut | null>(null)
  latest.current = valid ? cut : null
  const sent = useRef(false)
  const send = (move: Cut | null) => {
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

  useEffect(() => {
    const timer = setTimeout(() => sendRef.current(latest.current), Math.max(0, endsAt - Date.now()))
    return () => clearTimeout(timer)
  }, [endsAt])

  return (
    <>
      <Countdown endsAt={endsAt} limitMs={current.limitMs} />
      <CakeBoard
        cake={cake}
        label={`${CAKE_NAMES[cake.kind].name} vista dall’alto`}
        editing={pending ? undefined : { cut, onChange: setCut }}
      />
      <p className={styles.hint} role="status">
        {cut === null
          ? 'Trascina il dito sul dolce per tagliarlo.'
          : valid
            ? 'Sposta le maniglie per correggere, poi conferma.'
            : 'Il taglio deve attraversare il dolce da bordo a bordo.'}
      </p>
      <FormError message={error} />
      <Button disabled={!valid || pending} onClick={() => send(cut)}>
        Conferma il taglio
      </Button>
    </>
  )
}

/** Il tempo che resta: una barra che si accorcia e i secondi. Negli ultimi 5 diventa rossa. */
function Countdown({ endsAt, limitMs }: { endsAt: number; limitMs: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [])
  const left = Math.max(0, endsAt - now)
  const seconds = Math.ceil(left / 1000)
  return (
    <div className={`${styles.clock} ${left <= 5000 ? styles.hurry : ''}`} role="timer" aria-label={`${seconds} secondi`}>
      <div className={styles.track} aria-hidden="true">
        <i style={{ width: `${(100 * left) / limitMs}%` }} />
      </div>
      <span>{seconds}</span>
    </div>
  )
}

function Revealed({ guest, done: { cake, cut }, color }: { guest: PlayerDto; done: DoneCake; color: string }) {
  return (
    <>
      <CakeBoard cake={cake} label={`${CAKE_NAMES[cake.kind].name} tagliata`} reveal={cut ?? undefined} />
      {cut ? (
        <Result guest={guest} cake={cake} cut={cut} color={color} />
      ) : (
        <div className={styles.result} role="status">
          <p className={styles.resultTitle}>Tempo scaduto</p>
          <p className={styles.verdict}>Nessun taglio: scarto di {formatTenths(WORST_CUT)} punti percentuali.</p>
        </div>
      )}
    </>
  )
}

function Request({ guest, cake }: { guest: PlayerDto; cake: Cake }) {
  return (
    <div className={styles.request}>
      <Avatar avatar={guest.avatar} size={48} />
      <p>
        <strong>{guest.name}</strong> vuole <strong>{portionName(cake.portion)}</strong> {CAKE_NAMES[cake.kind].of}
        {!isPercent(cake.portion) && <span className={styles.target}>{formatPercent(targetOf(cake))}</span>}
      </p>
    </div>
  )
}

function Result({ guest, cake, cut, color }: { guest: PlayerDto; cake: Cake; cut: Cut; color: string }) {
  const { share } = pieceOf(cake, cut)
  const target = targetOf(cake)
  const error = errorOf(cake, cut)
  return (
    <div className={styles.result} role="status">
      <div>
        <p className={styles.resultTitle}>La fetta di {guest.name}</p>
        <p>
          <span className={styles.share}>{formatPercent(share)}</span>{' '}
          <span className={styles.soft}>richiesta {formatPercent(target)}</span>
        </p>
      </div>
      <div className={styles.bar} aria-hidden="true">
        <i style={{ width: `${Math.min(100, share)}%`, background: color }} />
        <b style={{ left: `${target}%` }} />
      </div>
      <p className={styles.verdict}>{error === 0 ? 'Fetta perfetta!' : `Scarto di ${formatTenths(error)} punti percentuali.`}</p>
    </div>
  )
}
