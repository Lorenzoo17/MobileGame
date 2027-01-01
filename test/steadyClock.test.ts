import assert from 'node:assert/strict'
import { test } from 'node:test'
import { steadyClock } from '../src/lib/steadyClock.ts'

/** Gli avvisi arrivano in ritardo di qualche millisecondo, ogni volta diverso. */
const late = (i: number) => (i * 7.3) % 6

test('I fotogrammi durano tutti uguale, anche se gli avvisi arrivano a singhiozzo', () => {
  const clock = steadyClock()
  const shown = Array.from({ length: 200 }, (_, i) => clock(1_000 + i * 16.7 + late(i)))
  const gaps = shown.slice(1).map((t, i) => t - shown[i]!)
  for (const gap of gaps.slice(40)) assert.ok(Math.abs(gap - 16.7) < 2, `un fotogramma di ${gap} ms`)
  assert.ok(Math.abs(shown.at(-1)! - (1_000 + 199 * 16.7)) < 12, 'non si allontana dall’ora vera')
})

test('Un fotogramma perso vale doppio, e il tempo non torna mai indietro', () => {
  const clock = steadyClock()
  const times = Array.from({ length: 60 }, (_, i) => i).filter((i) => i !== 40)
  const shown = times.map((i) => clock(i * 16.7))
  assert.ok(Math.abs(shown[40]! - shown[39]! - 33.4) < 1)
  assert.ok(shown.every((t, i) => !i || t >= shown[i - 1]!))
  // Dopo una lunga pausa riprende dall'ora vera.
  assert.ok(Math.abs(clock(9_000) - 9_000) < 40)
})
