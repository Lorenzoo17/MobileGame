import { Undo2 } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { checkRoute, tapStop, type FerryMap, type RouteCheck } from '../../../../shared/ferry.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { FerryBoard } from './FerryBoard.tsx'
import styles from './FerryGame.module.css'

function Hud({ fuel, check }: { fuel: number; check: RouteCheck }) {
  const { fuelUsed, passengers } = check
  const left = fuel - fuelUsed
  return (
    <div className={styles.hud}>
      <div>
        <p className={styles.label}>
          <span>Carburante</span>
          <span>{left >= 0 ? `${left} su ${fuel}` : `${-left} di troppo`}</span>
        </p>
        <div className={left < 0 ? `${styles.tank} ${styles.tankOver}` : styles.tank} aria-hidden="true">
          {Array.from({ length: fuel }, (_, i) => (
            <i key={i} className={left < 0 || i < left ? styles.full : undefined} />
          ))}
        </div>
      </div>
      <p className={styles.passengers}>
        <span className={styles.count}>{passengers}</span>
        <br />
        {passengers === 1 ? 'passeggero' : 'passeggeri'}
      </p>
    </div>
  )
}

function hintFor(check: RouteCheck, stops: number, fuel: number, validHint: string): string {
  if (check.fuelUsed > fuel) return 'Troppo carburante: cambia strada.'
  if (check.arrived) return validHint
  return stops === 1 ? 'Tocca un’isola collegata al Porto.' : 'Continua fino alla Boa.'
}

type Props = {
  map: FerryMap
  boatColor: string
  submitLabel: (passengers: number) => string
  /** Suggerimento mostrato quando la rotta si può consegnare. */
  validHint: string
  onSubmit: (route: string[]) => void
  /** Avvisa quando c'è una rotta iniziata, che uscendo andrebbe persa. */
  onStarted?: (started: boolean) => void
  pending?: boolean
  error?: string
  /** Prende il posto dei comandi quando la partita è finita. */
  outcome?: ReactNode
}

export function FerryGame({ map, boatColor, submitLabel, validHint, onSubmit, onStarted, pending = false, error, outcome }: Props) {
  const [route, setRoute] = useState([map.start])
  const check = checkRoute(map, route)
  const locked = pending || outcome !== undefined
  const changeRoute = (next: string[]) => {
    setRoute(next)
    onStarted?.(next.length > 1)
  }
  const sail = (id: string) => {
    const next = tapStop(map, route, id)
    if (!next) return play('ferry.no')
    if (next.length > route.length) play('ferry.sail', { n: next.length - 2 })
    else if (next.length < route.length) play('ferry.undo')
    changeRoute(next)
  }
  const voyages = useMemo(() => [{ id: 'mia', route, color: boatColor }], [route, boatColor])

  return (
    <div className={styles.game}>
      <Hud fuel={map.fuel} check={check} />
      <FerryBoard className={styles.board} map={map} voyages={voyages} onTap={locked ? undefined : sail} />
      {outcome ?? (
        <>
          <p className={styles.hint} role="status">
            {hintFor(check, route.length, map.fuel, validHint)}
          </p>
          <FormError message={error} />
          <div className={styles.actions}>
            <button
              type="button"
              className={styles.undo}
              data-sound="none"
              aria-label="Torna indietro di una fermata"
              disabled={locked || route.length === 1}
              onClick={() => {
                play('ferry.undo')
                changeRoute(route.slice(0, -1))
              }}
            >
              <Undo2 size={24} strokeWidth={2.75} />
            </button>
            <Button
              data-sound="none"
              disabled={!check.valid || pending}
              onClick={() => {
                play('ferry.horn')
                onSubmit(route)
              }}
            >
              {check.valid ? submitLabel(check.passengers) : 'Arriva alla Boa'}
            </Button>
          </div>
        </>
      )}
    </div>
  )
}
