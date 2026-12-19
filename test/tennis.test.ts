import assert from 'node:assert/strict'
import { test } from 'node:test'
import { tennisGame } from '../server/games/tennis.ts'
import type { AttemptDto, ChallengeDto } from '../shared/api.ts'
import {
  acceptableTennis,
  BALL_RADIUS,
  countTennis,
  gapAt,
  generateTennisData,
  HALF_LENGTH,
  HALF_WIDTH,
  HIT_HEIGHT,
  incoming,
  lifeOf,
  NET_HEIGHT,
  pace,
  playTennis,
  REACH,
  returned,
  SHOTS,
  tennisAccuracy,
  tennisLimitMs,
  tennisMoveSchema,
  type TennisData,
  type TennisMove,
  type Touch,
} from '../shared/tennis.ts'
import { setup } from './setup.ts'

test('la pallina fa una parabola, passa sopra la rete, rimbalza in campo e poi si perde', () => {
  for (let i = 0; i < 20; i++) {
    const { shots } = generateTennisData()
    assert.equal(shots.length, SHOTS)
    shots.forEach((shot, n) => {
      const start = incoming(shot, 0)
      assert.deepEqual([start.x, start.y, start.z], [...shot.from, HIT_HEIGHT])
      const ground = incoming(shot, shot.fly)
      assert.ok(Math.abs(ground.z - BALL_RADIUS) < 1e-9, 'tocca terra al rimbalzo')
      assert.ok(Math.abs(ground.x) <= HALF_WIDTH && ground.y > 0 && ground.y <= HALF_LENGTH, 'rimbalza in campo')
      const atNet = incoming(shot, (shot.fly * shot.from[1]) / (shot.from[1] - shot.to[1]))
      assert.ok(Math.abs(atNet.y) < 1e-6 && atNet.z > NET_HEIGHT + BALL_RADIUS, `pallina ${n} sopra la rete`)
      // La parabola: sale, arriva in cima una volta sola e scende.
      const heights = Array.from({ length: 40 }, (_, k) => incoming(shot, (shot.fly * k) / 39).z)
      const turns = heights.slice(2).filter((z, k) => heights[k + 1]! > heights[k]! && heights[k + 1]! >= z).length
      assert.ok(turns <= 1 && heights.every((z) => z < 4.5))
      assert.ok(Math.abs(incoming(shot, lifeOf(shot)).z - BALL_RADIUS) < 0.05, 'il secondo rimbalzo')
      if (n > 0) assert.ok(shot.at > shots[n - 1]!.at + lifeOf(shots[n - 1]!), 'un colpo alla volta')
    })
  }
})

test('il tiro di chi gioca arriva dove l’avversario colpirà, e passa la rete', () => {
  const data = generateTennisData()
  playTennis(data, 40).hits.forEach(([ms], n) => {
    const hit = incoming(data.shots[n]!, ms - data.shots[n]!.at)
    const next = data.shots[n + 1]!
    const [from, to] = [returned(hit, ms, next, ms), returned(hit, ms, next, next.at)]
    assert.deepEqual([from.x, from.y, from.z], [hit.x, hit.y, hit.z])
    assert.ok(Math.hypot(to.x - next.from[0], to.y - next.from[1], to.z - HIT_HEIGHT) < 1e-9)
    const net = returned(hit, ms, next, ms + ((next.at - ms) * hit.y) / (hit.y - next.from[1]))
    assert.ok(net.z > NET_HEIGHT + BALL_RADIUS * 0.5)
  })
})

test('sempre più difficile, ma ogni pallina si può prendere', () => {
  for (let n = 1; n < SHOTS; n++) {
    const [a, b] = [pace(n - 1), pace(n)]
    assert.ok(b.fly <= a.fly && b.rest <= a.rest && b.wide >= a.wide && b.drops >= a.drops)
  }
  assert.ok(pace(30).fly < pace(0).fly / 2)
  for (let i = 0; i < 20; i++) {
    const data = generateTennisData()
    const all = playTennis(data, SHOTS)
    assert.equal(all.hits.length, SHOTS)
    assert.deepEqual(countTennis(data, all), { score: SHOTS, tiebreak: 0 })
  }
})

test('i punti sono le palline prese; a parità chi è arrivato più vicino', () => {
  const data = generateTennisData()
  const five = playTennis(data, 5)
  const result = countTennis(data, five)!
  assert.equal(result.score, 5)
  const gap = gapAt(data.shots[5]!, five.miss![0], [five.miss![1] / 100, five.miss![2] / 100])!
  assert.equal(result.tiebreak, Math.max(0, Math.round(1000 - gap * 100)))
  assert.deepEqual(countTennis(data, { hits: five.hits, miss: null }), { score: 5, tiebreak: 0 })
  assert.deepEqual([0, 5, 15, 30, 49, 50, 200].map(tennisAccuracy), [0, 20, 50, 80, 99, 100, 100])
})

test('partite impossibili rifiutate: da lontano, fuori tempo, troppo veloci, mandate troppo presto', () => {
  const data = generateTennisData()
  const good = playTennis(data, 3)
  const change = (n: number, hit: Touch): TennisMove => ({ ...good, hits: good.hits.map((h, i) => (i === n ? hit : h)) })
  const [ms, x, y] = good.hits[1]!
  const aside = x > 0 ? x - (REACH + 0.5) * 100 : x + (REACH + 0.5) * 100
  assert.equal(countTennis(data, change(1, [ms, Math.round(aside), y])), null, 'troppo lontano')
  assert.equal(countTennis(data, change(1, [data.shots[1]!.at - 50, x, y])), null, 'non ancora tirata')
  assert.equal(countTennis(data, change(1, [data.shots[1]!.at + lifeOf(data.shots[1]!) + 50, x, y])), null, 'già persa')
  // Una pallina lontanissima dalla partenza, presa subito: non si può correre così.
  const rush: TennisData = { shots: [{ at: 0, from: [3, -4], to: [3, 1.6], fly: 120 }, data.shots[1]!] }
  const ball = incoming(rush.shots[0]!, 130)
  assert.equal(countTennis(rush, { hits: [[130, Math.round(ball.x * 100), Math.round(Math.max(1.5, ball.y) * 100)]], miss: null }), null)
  const last = good.miss![0]
  assert.equal(acceptableTennis(data, good, last), true)
  assert.equal(acceptableTennis(data, good, last - 2_000), false, 'il tempo non è ancora passato')
  assert.ok(!tennisMoveSchema.safeParse({ hits: [[10, 0, -300]], miss: null }).success, 'oltre la rete')
  assert.ok(!tennisMoveSchema.safeParse({ hits: [[1.5, 0, 300]], miss: null }).success)
})

test('in gara: un turno solo, il server rifà la partita e la chiude', async () => {
  const s = await setup({ games: [tennisGame] })
  const {
    people: [vale],
    base,
    group,
    today,
  } = await s.groupOf('vale', 'luca')
  const { date } = await today()
  const challenge = (await vale!.call('GET', `${base}/challenges/${date}`)).body as ChallengeDto<TennisData>
  assert.deepEqual([challenge.game.id, challenge.data], ['tennis', null])
  const data = s.ctx.daos.challenges.find(group.id, date)!.data as TennisData
  const attempt = `${base}/challenges/${date}/attempt`
  const first = (await vale!.call('POST', `${attempt}/next`, {})).body as AttemptDto<TennisData>
  assert.deepEqual([first.total, first.current?.limitMs], [1, tennisLimitMs(data)])
  const move = playTennis(data, 6)
  const early = await vale!.call('POST', `${attempt}/move`, { move })
  assert.equal(early.body.error.code, 'INVALID_MOVE', 'sei palline in un istante')
  s.clock.advance(move.miss![0] + 1_300)
  const done = (await vale!.call('POST', `${attempt}/move`, { move })).body as AttemptDto<TennisData>
  assert.equal(done.finished, true)
})
