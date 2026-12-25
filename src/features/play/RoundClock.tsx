import { useEffect, useState } from 'react'
import { play } from '../../audio/engine.ts'
import styles from './RoundClock.module.css'

/**
 * Il tempo che resta di un turno: una barra che si accorcia e i secondi. Negli ultimi 5 diventa corallo.
 * limitMs è il tempo che la barra rappresenta: se il turno ne ha di più (prima si guarda, poi si risponde)
 * la barra resta piena finché non comincia. over: il turno è già finito, gli ultimi secondi non si sentono più.
 */
export function RoundClock({ endsAt, limitMs, over = false }: { endsAt: number; limitMs: number; over?: boolean }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [])
  const left = Math.min(limitMs, Math.max(0, endsAt - now))
  const seconds = Math.ceil(left / 1000)
  useEffect(() => {
    if (!over && seconds > 0 && seconds <= 5) play('game.tick')
  }, [seconds, over])
  return (
    <div className={`${styles.clock} ${left <= 5000 ? styles.hurry : ''}`} role="timer" aria-label={`${seconds} secondi`}>
      <div className={styles.track} aria-hidden="true">
        <i style={{ transform: `translateX(${(100 * left) / limitMs - 100}%)` }} />
      </div>
      <span>{seconds}</span>
    </div>
  )
}
