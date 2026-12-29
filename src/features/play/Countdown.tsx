import { Clock } from 'lucide-react'
import { useEffect, useState } from 'react'

/** "5 h 12 min", "12 min", "meno di un minuto" */
export function formatLeft(ms: number) {
  const minutes = Math.floor(ms / 60_000)
  if (minutes < 1) return 'meno di un minuto'
  const hours = Math.floor(minutes / 60)
  return hours > 0 ? `${hours} h ${String(minutes % 60).padStart(2, '0')} min` : `${minutes} min`
}

/** Il tempo che resta per giocare. La fine della giornata la decide il server, nel fuso del gruppo. */
export function Countdown({ closesAt, className }: { closesAt: number; className?: string }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20_000)
    return () => clearInterval(timer)
  }, [])
  return (
    <p className={className}>
      <Clock size={18} strokeWidth={2.5} aria-hidden="true" />
      <span>
        <span className="sr-only">Si chiude tra </span>
        {formatLeft(Math.max(closesAt - now, 0))}
      </span>
    </p>
  )
}
