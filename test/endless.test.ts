import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onDemand } from '../shared/endless.ts'

test('i livelli su richiesta nascono solo quando si guardano, e una volta sola', () => {
  const made: number[] = []
  const levels = onDemand(5, (n) => {
    made.push(n)
    return { n }
  })
  assert.equal(levels.length, 5)
  assert.deepEqual(made, [])
  assert.equal(levels[2], levels[2])
  assert.deepEqual(made, [2])
  assert.deepEqual(levels.slice(0, 2), [{ n: 0 }, { n: 1 }])
  assert.deepEqual(made, [2, 0, 1])
  assert.deepEqual(
    JSON.parse(JSON.stringify(levels)),
    [0, 1, 2, 3, 4].map((n) => ({ n })),
  )
  assert.deepEqual(made, [2, 0, 1, 3, 4])
})
