import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { TrendDayDto } from '../shared/api.ts'
import { labelsOf, seriesOf, sinceOf, ticksOf } from '../src/features/leaderboard/trend.ts'

const day = (n: number, plays: [string, number][]): TrendDayDto => ({
  date: `2026-12-${String(n).padStart(2, '0')}`,
  plays: plays.map(([playerId, points]) => ({ playerId, points })),
})
const TREND = [
  day(1, [['a', 50]]),
  day(2, [
    ['a', 77],
    ['b', 60],
  ]),
  day(4, [['b', 110]]),
]

test('i gettoni si sommano e la posizione viene da lì, pari compresi', () => {
  assert.deepEqual(
    seriesOf(TREND, ['a', 'b', 'c'], 'gettoni').map((s) => s.values),
    [
      [50, 127, 127],
      [0, 60, 170],
      [0, 0, 0],
    ],
  )
  assert.deepEqual(
    seriesOf(TREND, ['a', 'b', 'c'], 'posizione').map((s) => s.values),
    [
      [1, 1, 2],
      [2, 2, 1],
      [2, 3, 3],
    ],
  )
})

test('il confronto parte da cinque giornate prima, o dalla prima', () => {
  assert.deepEqual([0, 4, 5, 6].map(sinceOf), [0, 0, 0, 1])
})

test('le tacche sono numeri tondi e contengono tutti i valori', () => {
  const at = (values: number[]) => [{ playerId: 'a', values }]
  assert.deepEqual(ticksOf('posizione', at([1]), 3), [3, 2, 1])
  for (const top of [0, 38, 41, 160, 999, 1000, 3162, 9871]) {
    const ticks = ticksOf('gettoni', at([top]), 1)
    assert.ok(ticks[0] === 0 && ticks.length === 5 && ticks.at(-1)! >= top, `${top}: ${ticks}`)
  }
})

test('sotto il grafico al massimo cinque giorni, dal primo all’ultimo', () => {
  assert.deepEqual(labelsOf(['x']), [0])
  assert.deepEqual(labelsOf(['x', 'y', 'z']), [0, 1, 2])
  assert.deepEqual(labelsOf(Array.from({ length: 29 }, () => 'x')), [0, 7, 14, 21, 28])
})
