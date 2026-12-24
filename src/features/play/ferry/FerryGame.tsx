import { Undo2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  checkRoute,
  coinsOf,
  goodRoutes,
  opening,
  pathOf,
  sail,
  tapStop,
  type FerryData,
  type FerryMove,
  type Play as Machine,
} from '../../../../shared/ferry.ts'
import { play } from '../../../audio/engine.ts'
import { Button } from '../../../components/Button.tsx'
import { FormError } from '../../../components/FormError.tsx'
import { useRoundSender, type RoundPlayProps } from '../rounds/RoundFlow.tsx'
import { FerryBoard } from './FerryBoard.tsx'
import styles from './FerryGame.module.css'

/** Dopo l'ultimo viaggio si resta un attimo a guardare com'è andata. */
const END_PAUSE_MS = 2_200

/** La mappa del viaggio appena finito resta lì finché non arriva quella dopo. */
type Shown = { level: number; route: string[]; until: number }

const Tank = ({ fuel, left }: { fuel: number; left: number }) => (
  <p className={styles.fuel}>
    <span>Carburante</span>
    <span className={left < 0 ? `${styles.tank} ${styles.tankOver}` : styles.tank} aria-hidden="true">
      {Array.from({ length: fuel }, (_, i) => (
        <i key={i} className={left < 0 || i < left ? styles.full : undefined} />
      ))}
    </span>
    <b>{left < 0 ? `${-left} di troppo` : `${left} su ${fuel}`}</b>
  </p>
)

/** Cinque viaggi: si toccano le isole, si vede quanto rende la rotta, e si salpa prima che finisca il tempo. */
export function FerryGame({ current, color, error, onMove }: RoundPlayProps<FerryData, FerryMove>) {
  const data = current.view
  const openedAt = current.endsAt - current.limitMs
  const sender = useRoundSender<FerryMove>(onMove, current.endsAt, error)
  const [machine, setMachine] = useState<Machine>(() => opening(data))
  const [route, setRoute] = useState([data.levels[0]!.start])
  const [closed, setClosed] = useState<Shown | null>(null)
  const bar = useRef<HTMLSpanElement>(null)
  const game = useRef({ machine, route, closed, trips: [] as FerryMove['trips'], tick: 0 })

  const change = (next: string[]) => {
    game.current.route = next
    setRoute(next)
  }

  /** Si parte: con la rotta pronta, o con quella che c'è quando il tempo è finito. */
  const depart = (ms: number) => {
    const g = game.current
    const { level } = g.machine
    const next = sail(data, g.machine, ms, g.route)
    if (!next) return
    g.trips = [...g.trips, [ms, pathOf(data.levels[level]!, g.route)]]
    g.closed = { level, route: g.route, until: next.over ? Infinity : next.start - 250 }
    g.machine = next
    setMachine(next)
    setClosed(g.closed)
    sender.latest.current = { trips: g.trips }
    const { coins } = next.trips.at(-1)!
    if (!coins) play('ferry.miss')
    else {
      play('ferry.horn')
      if (coins === goodRoutes(data.levels[level]!)[0]!.coins) play('game.mark', { n: level, after: 350 })
    }
    if (!next.over) return
    play('game.win', { after: 700 })
    sender.sendAfter({ trips: g.trips }, END_PAUSE_MS)
  }

  const frame = () => {
    const g = game.current
    if (g.closed?.until === Infinity) return
    const t = Date.now() - openedAt
    if (g.closed && t >= g.closed.until) {
      g.closed = null
      g.tick = 0
      setClosed(null)
      change([data.levels[g.machine.level]!.start])
      play('ferry.next')
    }
    if (g.closed || !bar.current) return
    const m = g.machine
    if (t >= m.end) {
      bar.current.style.transform = 'scaleX(0)'
      return depart(m.end - m.start)
    }
    const left = Math.max(0, Math.min(1, (m.end - Math.max(t, m.start)) / (m.end - m.start)))
    bar.current.style.transform = `scaleX(${left.toFixed(3)})`
    bar.current.style.background = left > 0.5 ? '#5fd87a' : left > 0.22 ? '#ffd43b' : '#ff4b3a'
    // Verso la fine si sente il tempo che scappa.
    const beat = Math.max(0, 6 - Math.ceil((m.end - t) / 1_000))
    if (beat > g.tick) play('game.tick')
    g.tick = beat
  }
  const frameRef = useRef(frame)
  frameRef.current = frame
  useEffect(() => {
    sender.latest.current ??= { trips: [] }
    let id = requestAnimationFrame(function loop() {
      frameRef.current()
      id = requestAnimationFrame(loop)
    })
    return () => cancelAnimationFrame(id)
  }, [openedAt]) // eslint-disable-line react-hooks/exhaustive-deps

  const shownLevel = closed?.level ?? machine.level
  const level = data.levels[shownLevel]!
  const shownRoute = closed?.route ?? route
  const voyages = useMemo(() => [{ id: `viaggio-${shownLevel}`, route: shownRoute, color }], [shownLevel, shownRoute, color])
  const live = !closed
  const check = checkRoute(level, shownRoute)
  const best = useMemo(() => goodRoutes(level)[0]!.coins, [level])

  const tap = (id: string) => {
    const g = game.current
    if (g.closed) return
    const next = tapStop(level, g.route, id)
    if (!next) return play('ferry.no')
    if (next.length > g.route.length) play('ferry.sail', { n: next.length - 2 })
    else if (next.length < g.route.length) play('ferry.undo')
    change(next)
  }

  const trip = closed && machine.trips.at(-1)
  const label = check.valid
    ? `Salpa: ${coinsOf(level, shownRoute)} gettoni`
    : check.fuelUsed > level.fuel
      ? 'Troppo carburante'
      : 'Arriva alla Boa'
  return (
    <div className={styles.play}>
      <div className={styles.sign}>
        <p>
          <span>
            Viaggio <b>{shownLevel + 1}</b> di {data.levels.length}
          </span>
          <span role="status">
            A bordo <b>{check.passengers}</b>
          </span>
          <span>
            Gettoni <b>{machine.coins.toLocaleString('it-IT')}</b>
          </span>
        </p>
        <span className={styles.time}>
          <span ref={bar} />
        </span>
      </div>

      <div className={styles.sea}>
        <FerryBoard className={styles.board} map={level} voyages={voyages} onTap={live ? tap : undefined} />
        {/* Il mare copre e scopre la mappa quando se ne apre una nuova. */}
        <span key={shownLevel} className={shownLevel ? styles.wave : undefined} />
        {trip && (
          <p className={trip.coins ? styles.flash : `${styles.flash} ${styles.missed}`}>
            {trip.coins ? (
              <>
                Si parte! <b>+{trip.coins}</b>
              </>
            ) : (
              'Tempo finito!'
            )}
            <small>{trip.coins === best ? 'La rotta migliore!' : `Il massimo era ${best}`}</small>
          </p>
        )}
      </div>

      <div className={styles.panel}>
        <Tank fuel={level.fuel} left={level.fuel - check.fuelUsed} />
        <div className={styles.actions}>
          <button
            type="button"
            className={styles.undo}
            data-sound="none"
            aria-label="Torna indietro di una fermata"
            disabled={!live || route.length === 1}
            onClick={() => {
              play('ferry.undo')
              change(route.slice(0, -1))
            }}
          >
            <Undo2 size={24} strokeWidth={2.75} />
          </button>
          <Button
            data-sound="none"
            disabled={!live || !check.valid}
            onClick={() => depart(Math.max(0, Math.round(Date.now() - openedAt - machine.start)))}
          >
            {label}
          </Button>
        </div>
        <FormError message={error} />
      </div>
    </div>
  )
}
