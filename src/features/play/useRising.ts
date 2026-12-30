import { useEffect, useState } from 'react'
import { calm } from '../../lib/calm.ts'

/** L'ultimo numero mostrato: tornando da una partita si riparte da lì. */
const shown = new Map<string, number>()
const DELAY_MS = 450
const RISE_MS = 800

/** Un numero che, quando cresce, sale contando. Dice anche se in questo momento sta salendo. */
export function useRising(key: string, value: number) {
  const [now, setNow] = useState(() => shown.get(key) ?? value)
  useEffect(() => {
    const from = shown.get(key) ?? value
    if (calm || from >= value) {
      shown.set(key, value)
      setNow(value)
      return
    }
    const start = performance.now() + DELAY_MS
    let frame = requestAnimationFrame(function step(time) {
      const t = Math.min(1, Math.max(0, (time - start) / RISE_MS))
      setNow(Math.round(from + (value - from) * (1 - (1 - t) ** 3)))
      if (t < 1) frame = requestAnimationFrame(step)
      else shown.set(key, value)
    })
    return () => cancelAnimationFrame(frame)
  }, [key, value])
  return { now, rising: now !== value }
}
