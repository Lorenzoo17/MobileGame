import assert from 'node:assert/strict'
import { test } from 'node:test'
import { marblesGame } from '../server/games/marbles.ts'
import type { AttemptDto, ChallengeDto, ChallengeResultsDto } from '../shared/api.ts'
import {
  acceptableMarbles,
  autoplay,
  CAP_MM,
  countMarbles,
  distanceMm,
  FOUL,
  generateMarbleData,
  HALF,
  LAUNCH,
  LENGTH,
  MARBLES,
  MARBLES_LIMIT_MS,
  marbleMoveSchema,
  marblesAccuracy,
  RADIUS,
  replay,
  rollAll,
  shotOf,
  TICK_MS,
  totalMmOf,
  WORST_MM,
  type MarbleData,
} from '../shared/marbles.ts'
import { setup } from './setup.ts'

const empty: MarbleData = { target: [0, 10], obstacles: [] }

/** Numeri a caso ma sempre gli stessi: le prove non cambiano da una volta all'altra. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

test('le piste: bersaglio in fondo, ostacoli dentro la pista e lontani dal centro, e si può arrivare al centro', () => {
  for (let i = 0; i < 20; i++) {
    const data = generateMarbleData()
    const [tx, ty] = data.target
    assert.ok(Math.abs(tx) < HALF - 1 && ty > 9 && ty < LENGTH - 2)
    assert.ok(data.obstacles.length >= 3)
    for (const o of data.obstacles) {
      const ends = o.kind === 'paletto' ? [o.at] : [o.a, o.b]
      for (const [x, y] of ends) {
        assert.ok(Math.abs(x) < HALF && y > FOUL && y < LENGTH)
        assert.ok(Math.hypot(x - tx, y - ty) > 1)
      }
    }
  }
  for (const stuck of [0, 0.5, 0.999]) assert.ok(generateMarbleData(() => stuck).target)
})

test('una biglia rotola dritta, rallenta e si ferma; più spinta, più lontano', () => {
  const near = rollAll(empty, [], shotOf(0, 5)).marbles[0]!
  const far = rollAll(empty, [], shotOf(0, 7)).marbles[0]!
  assert.equal(near.x, 0)
  assert.ok(near.y > LAUNCH[1] && far.y > near.y)
  assert.deepEqual([near.vx, near.vy, far.vx, far.vy], [0, 0, 0, 0])
  // Troppo forte: sbatte in fondo e torna indietro, ma la sponda non la lascia uscire.
  const hard = rollAll(empty, [], shotOf(0, 11)).marbles[0]!
  assert.ok(hard.y <= LENGTH - RADIUS)
  // Troppo piano: non passa la riga e cade nella canaletta.
  assert.equal(rollAll(empty, [], [0, 40]).marbles[0]!.out, true)
})

test('le sponde fanno rimbalzare, e una biglia ne spinge un’altra', () => {
  const side = rollAll(empty, [], shotOf(0.6, 8)).marbles[0]!
  assert.ok(side.x < HALF - RADIUS + 1e-9 && side.x > -HALF)
  const first = rollAll(empty, [], shotOf(0, 6.2)).marbles
  const second = rollAll(empty, first, shotOf(0, 8)).marbles
  assert.ok(second[0]!.y > first[0]!.y + 0.5, 'la prima è stata spinta avanti')
  // Le biglie non si sovrappongono.
  assert.ok(Math.hypot(second[0]!.x - second[1]!.x, second[0]!.y - second[1]!.y) >= 2 * RADIUS - 1e-6)
})

test('il punteggio: millimetri dal centro, le perse e le mancanti contano 120 cm', () => {
  assert.deepEqual(countMarbles(empty, { shots: [] }), { score: 0, tiebreak: 0 })
  const one = rollAll(empty, [], shotOf(0, 6.2)).marbles[0]!
  const mm = distanceMm(empty, one)
  const outcome = countMarbles(empty, { shots: [shotOf(0, 6.2)] })!
  assert.equal(totalMmOf(outcome.score), mm + 4 * CAP_MM)
  assert.equal(countMarbles(empty, { shots: [[0, 40]] })!.score, 0, 'nella canaletta')
  assert.equal(countMarbles(empty, { shots: Array.from({ length: 6 }, () => shotOf(0, 6)) }), null, 'sei biglie')
  assert.equal(countMarbles(empty, { shots: [[1200, 300]] }), null, 'troppo forte')
  assert.equal(marbleMoveSchema.safeParse({ shots: [[0, -100]] }).success, false, 'all’indietro')
  assert.equal(marbleMoveSchema.safeParse({ shots: [[0.5, 300]] }).success, false)
  assert.equal(marblesAccuracy(WORST_MM - 230), 100)
  assert.equal(marblesAccuracy(0), 0)
  assert.ok(marblesAccuracy(WORST_MM - 300) >= 89 && marblesAccuracy(WORST_MM - 300) < 100)
})

test('chi mira bene sta più vicino; la partita rifatta torna uguale', () => {
  let good = 0
  let bad = 0
  const random = seeded(7)
  for (let i = 0; i < 4; i++) {
    const data = generateMarbleData(random)
    good += totalMmOf(countMarbles(data, autoplay(data, { noise: 5, random }))!.score)
    bad += totalMmOf(countMarbles(data, autoplay(data, { noise: 120, random }))!.score)
  }
  assert.ok(good < bad, `${good} ${bad}`)
  assert.ok(good / 4 < 500)
  const data = generateMarbleData()
  const move = autoplay(data, { noise: 30 })
  assert.equal(move.shots.length, MARBLES)
  assert.deepEqual(replay(data, move), replay(data, move))
  assert.ok(replay(data, move)!.ticks * TICK_MS < MARBLES_LIMIT_MS)
})

test('in gara: un turno solo, e i rotolamenti li rifà il server', async () => {
  const s = await setup({ games: [marblesGame] })
  const {
    people: [vale, luca],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<MarbleData>
  assert.deepEqual([challenge.game.id, challenge.data], ['biglie', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as MarbleData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<MarbleData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, MARBLES_LIMIT_MS])
  const move = autoplay(data, { noise: 20 })
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'cinque biglie in un istante')
  assert.equal(acceptableMarbles(data, move, 0), false)
  s.clock.advance(Math.ceil(replay(data, move)!.ticks * TICK_MS) + 1_000)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<MarbleData>
  assert.equal(done.finished, true)
  // Luca non lancia niente.
  await s.playRounds(luca!, group.id, [{ shots: [] }])
  const seen = (await vale!.call('GET', `${base}/challenges/${date}/results`)).body as ChallengeResultsDto<MarbleData>
  assert.deepEqual(
    seen.entries.map((e) => [e.player.name, e.score]),
    [
      ['vale', countMarbles(data, move)!.score],
      ['luca', 0],
    ],
  )
})
